import { Router } from "express";
import { Prisma, SaleStatus } from "@prisma/client";
import { prisma } from "../prisma";
import { loginRequired, rolesRequired, currentUser } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializeSale, serializeSaleReturn } from "../serializers";
import { notFound } from "../utils/notFound";
import { getPagination, buildMeta } from "../utils/pagination";
import { wrapAsync } from "../utils/wrapAsync";
import { toDecimal, ValidationError } from "../utils/money";
import { generateInvoiceNo } from "../utils/invoiceNumber";
import { paymentMethodFromApi, isValidPaymentMethod } from "../utils/enums";
import { buildInvoicePdf } from "../utils/pdf";

export const salesRouter = Router();

const saleInclude = {
  items: { include: { product: true } },
  customer: true,
  createdBy: true,
} satisfies Prisma.SaleInclude;

salesRouter.get(
  "",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const where: Prisma.SaleWhereInput = {};
    const customerId = req.query.customer_id ? Number(req.query.customer_id) : undefined;
    if (customerId) where.customerId = customerId;

    const dateFrom = req.query.date_from as string | undefined;
    const dateTo = req.query.date_to as string | undefined;
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
    }

    const { page, pageSize, skip, take } = getPagination(req);
    const [items, total] = await Promise.all([
      prisma.sale.findMany({ where, include: saleInclude, orderBy: { createdAt: "desc" }, skip, take }),
      prisma.sale.count({ where }),
    ]);
    res.json({ items: items.map((s) => serializeSale(s, false)), meta: buildMeta(page, pageSize, total) });
  })
);

salesRouter.get(
  "/:id",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const sale = await prisma.sale.findUnique({ where: { id: Number(req.params.id) }, include: saleInclude });
    if (!sale) return notFound(res);
    res.json({ item: serializeSale(sale, true) });
  })
);

salesRouter.get(
  "/:id/pdf",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const sale = await prisma.sale.findUnique({ where: { id: Number(req.params.id) }, include: saleInclude });
    if (!sale) return notFound(res);
    const settings = await prisma.settings.findUnique({ where: { id: 1 } });

    const pdfBuffer = await buildInvoicePdf({
      documentLabel: "Sales Invoice",
      invoiceNo: sale.invoiceNo,
      createdAt: sale.createdAt,
      partyLabel: "Customer",
      partyName: sale.customer ? `${sale.customer.name} (${sale.customer.mobile})` : "Walk-in Customer",
      extraInfo: [
        ["Payment Method", titleCase(sale.paymentMethod.replace("_", " "))],
        ["Served by", sale.createdBy ? sale.createdBy.fullName : "-"],
      ],
      items: sale.items.map((i) => ({
        productName: i.product?.name ?? null,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        discount: i.discount,
        vat: i.vat,
        total: i.total,
      })),
      subtotal: sale.subtotal,
      discountTotal: sale.discountTotal,
      vatTotal: sale.vatTotal,
      previousDue: sale.previousDue,
      grandTotal: sale.grandTotal,
      amountPaid: sale.amountPaid,
      amountDue: sale.amountDue,
      settings: settings
        ? {
            shopName: settings.shopName,
            phone: settings.phone,
            address: settings.address,
            invoiceFooter: settings.invoiceFooter,
            currency: settings.currency,
          }
        : null,
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename=${sale.invoiceNo}.pdf`);
    res.send(pdfBuffer);
  })
);

function titleCase(s: string): string {
  return s.replace(/\w\S*/g, (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());
}

interface ItemPayload {
  product_id?: number;
  quantity?: unknown;
  unit_price?: unknown;
  discount?: unknown;
  vat?: unknown;
}

salesRouter.post(
  "",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const data = req.body || {};
    const itemsPayload: ItemPayload[] = data.items || [];
    const user = (await currentUser(req))!;

    const customerName = String(data.customer_name || "").trim();
    const customerPhone = String(data.customer_phone || "").trim();
    if (!customerName || !customerPhone) {
      return res.status(400).json({ error: "Customer name and phone number are required" });
    }

    if (data.payment_method !== undefined && !isValidPaymentMethod(String(data.payment_method))) {
      return res.status(400).json({ error: "Invalid payment method" });
    }
    const paymentMethod = paymentMethodFromApi(String(data.payment_method || "cash"));

    try {
      const result = await prisma.$transaction(async (tx) => {
        // Every sale is tied to a customer. Phone is the identity key: an
        // existing customer with this phone is reused (so their history and
        // due accumulate), otherwise a new customer record is created.
        let customer = await tx.customer.findFirst({ where: { mobile: customerPhone, isActive: true } });
        if (customer) {
          if (customer.name !== customerName) {
            customer = await tx.customer.update({ where: { id: customer.id }, data: { name: customerName } });
          }
        } else {
          customer = await tx.customer.create({ data: { name: customerName, mobile: customerPhone, previousDue: 0 } });
        }

        // A cart with no items is only valid as a pure due-settlement
        // payment against an existing balance (the "Due Clear" flow).
        const isDuePayment = itemsPayload.length === 0;
        if (isDuePayment && toDecimal(customer.previousDue).lte(0)) {
          throw new ValidationError("Add at least one product, or search a customer with an outstanding due");
        }

        const productIds = itemsPayload.map((i) => Number(i.product_id));
        const products =
          productIds.length > 0
            ? await tx.$queryRaw<
                {
                  id: number;
                  name: string;
                  sellingPrice: Prisma.Decimal;
                  purchasePrice: Prisma.Decimal;
                  currentStock: Prisma.Decimal;
                  reservedStock: Prisma.Decimal;
                }[]
              >(Prisma.sql`SELECT id, name, selling_price as sellingPrice, purchase_price as purchasePrice, current_stock as currentStock, reserved_stock as reservedStock FROM products WHERE id IN (${Prisma.join(productIds)}) FOR UPDATE`)
            : [];
        const productMap = new Map(products.map((p) => [p.id, p]));

        let subtotal = new Prisma.Decimal(0);
        let discountTotal = new Prisma.Decimal(0);
        let vatTotal = new Prisma.Decimal(0);
        let itemsTotal = new Prisma.Decimal(0);
        const saleItemsData: {
          productId: number;
          quantity: Prisma.Decimal;
          unitPrice: Prisma.Decimal;
          unitCost: Prisma.Decimal;
          discount: Prisma.Decimal;
          vat: Prisma.Decimal;
          total: Prisma.Decimal;
        }[] = [];

        for (const item of itemsPayload) {
          const product = productMap.get(Number(item.product_id));
          if (!product) throw new ValidationError(`Invalid product id ${item.product_id}`);

          const quantity = toDecimal(item.quantity);
          const unitPrice = toDecimal(item.unit_price ?? product.sellingPrice);
          const discount = toDecimal(item.discount ?? 0);
          const vat = toDecimal(item.vat ?? 0);

          if (quantity.lte(0)) throw new ValidationError("Quantity must be greater than zero");
          if (unitPrice.lt(0) || discount.lt(0) || vat.lt(0)) {
            throw new ValidationError("Price, discount and VAT cannot be negative");
          }
          const availableStock = toDecimal(product.currentStock).minus(toDecimal(product.reservedStock));
          if (quantity.gt(availableStock)) {
            throw new ValidationError(`Insufficient stock for '${product.name}'. Available: ${availableStock}`);
          }

          const lineSubtotal = quantity.times(unitPrice);
          const lineTotal = lineSubtotal.minus(discount).plus(vat);
          subtotal = subtotal.plus(lineSubtotal);
          discountTotal = discountTotal.plus(discount);
          vatTotal = vatTotal.plus(vat);
          itemsTotal = itemsTotal.plus(lineTotal);

          // Snapshot the cost at the moment of sale: re-pricing a product later
          // must not retroactively change the profit already booked on this sale.
          saleItemsData.push({
            productId: product.id,
            quantity,
            unitPrice,
            unitCost: toDecimal(product.purchasePrice),
            discount,
            vat,
            total: lineTotal,
          });
        }

        // Carry the customer's outstanding balance into this invoice's total.
        const carriedDue = toDecimal(customer.previousDue);
        const grandTotal = itemsTotal.plus(carriedDue);

        const amountPaid = toDecimal(data.amount_paid ?? grandTotal.toString());
        if (amountPaid.lt(0)) throw new ValidationError("Amount paid cannot be negative");
        if (isDuePayment && amountPaid.lte(0)) {
          throw new ValidationError("Enter an amount to pay towards the due");
        }

        let amountDue = grandTotal.minus(amountPaid);
        if (amountDue.lt(0)) amountDue = new Prisma.Decimal(0);

        let notes: string | null = data.notes ?? null;
        if (isDuePayment && !notes) notes = "Due clearance payment";

        const invoiceNo = await generateInvoiceNo("SL", "sale");

        const sale = await tx.sale.create({
          data: {
            invoiceNo,
            customerId: customer.id,
            createdById: user.id,
            paymentMethod,
            subtotal,
            discountTotal,
            vatTotal,
            previousDue: carriedDue,
            itemsTotal,
            grandTotal,
            amountPaid,
            amountDue,
            notes,
            items: { create: saleItemsData },
          },
          include: saleInclude,
        });

        for (const item of saleItemsData) {
          const product = productMap.get(item.productId)!;
          const newStock = toDecimal(product.currentStock).minus(item.quantity);
          await tx.product.update({ where: { id: item.productId }, data: { currentStock: newStock } });
          await tx.inventoryLog.create({
            data: {
              productId: item.productId,
              movementType: "SALE",
              quantityChange: item.quantity.negated(),
              stockAfter: newStock,
              referenceType: "sale",
              referenceId: sale.id,
              createdById: user.id,
            },
          });
        }

        // The old balance was rolled into this invoice, so the customer's
        // new outstanding due is exactly this invoice's unpaid amount.
        await tx.customer.update({ where: { id: customer.id }, data: { previousDue: amountDue } });

        return sale;
      });

      await logActivity(req, "create_sale", "sale", result.id, result.invoiceNo);
      res.status(201).json({ item: serializeSale(result, true) });
    } catch (err) {
      if (err instanceof ValidationError) {
        return res.status(400).json({ error: err.message });
      }
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return res.status(409).json({ error: "Could not save sale, please retry" });
      }
      throw err;
    }
  })
);

salesRouter.post(
  "/:id/cancel",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const user = (await currentUser(req))!;

    try {
      const result = await prisma.$transaction(async (tx) => {
        const sale = await tx.sale.findUnique({ where: { id }, include: { items: { include: { product: true } } } });
        if (!sale) return { notFound: true as const };
        if (sale.status !== SaleStatus.COMPLETED) {
          throw new ValidationError("Only completed sales can be cancelled");
        }

        const returnedItemCount = await tx.saleReturnItem.count({ where: { saleReturn: { saleId: sale.id } } });
        if (returnedItemCount > 0) {
          throw new ValidationError(
            `Cannot cancel — ${returnedItemCount} item(s) have already been returned against this sale`
          );
        }

        // Cancelling rewinds the customer's live balance to what it was
        // before this invoice. That's only safe if no newer completed sale
        // exists for this customer — otherwise that later invoice's
        // carried-forward due (based on this one) would be stale, and
        // rewinding here would corrupt the customer's current balance
        // rather than fix it.
        if (sale.customerId) {
          const newerSale = await tx.sale.findFirst({
            where: { customerId: sale.customerId, status: SaleStatus.COMPLETED, createdAt: { gt: sale.createdAt } },
          });
          if (newerSale) {
            throw new ValidationError(
              `Cannot cancel — ${newerSale.invoiceNo} is a newer invoice for this customer and carries a balance forward from this one. Cancel that invoice first.`
            );
          }
        }

        for (const item of sale.items) {
          const newStock = toDecimal(item.product.currentStock).plus(toDecimal(item.quantity));
          await tx.product.update({ where: { id: item.productId }, data: { currentStock: newStock } });
          await tx.inventoryLog.create({
            data: {
              productId: item.productId,
              movementType: "RETURN",
              quantityChange: item.quantity,
              stockAfter: newStock,
              referenceType: "sale",
              referenceId: sale.id,
              note: "Sale cancelled",
              createdById: user.id,
            },
          });
        }

        if (sale.customerId) {
          await tx.customer.update({ where: { id: sale.customerId }, data: { previousDue: sale.previousDue } });
        }

        const updated = await tx.sale.update({ where: { id }, data: { status: SaleStatus.CANCELLED }, include: saleInclude });
        return { notFound: false as const, sale: updated };
      });

      if (result.notFound) return notFound(res);
      await logActivity(req, "cancel_sale", "sale", result.sale.id, result.sale.invoiceNo);
      res.json({ item: serializeSale(result.sale, true) });
    } catch (err) {
      if (err instanceof ValidationError) {
        return res.status(400).json({ error: err.message });
      }
      throw err;
    }
  })
);

const saleReturnInclude = {
  sale: true,
  customer: true,
  createdBy: true,
  items: { include: { product: true } },
} satisfies Prisma.SaleReturnInclude;

interface ReturnItemPayload {
  sale_item_id?: number;
  quantity?: unknown;
}

salesRouter.get(
  "/:id/returns",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const saleId = Number(req.params.id);
    const sale = await prisma.sale.findUnique({ where: { id: saleId } });
    if (!sale) return notFound(res);
    const returns = await prisma.saleReturn.findMany({
      where: { saleId },
      include: saleReturnInclude,
      orderBy: { createdAt: "desc" },
    });
    res.json({ items: returns.map((r) => serializeSaleReturn(r, true)) });
  })
);

salesRouter.post(
  "/:id/returns",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const saleId = Number(req.params.id);
    const user = (await currentUser(req))!;
    const data = req.body || {};
    const itemsPayload: ReturnItemPayload[] = data.items || [];

    if (data.refund_method !== undefined && !isValidPaymentMethod(String(data.refund_method))) {
      return res.status(400).json({ error: "Invalid payment method" });
    }
    const refundMethod = paymentMethodFromApi(String(data.refund_method || "cash"));

    try {
      const result = await prisma.$transaction(async (tx) => {
        const sale = await tx.sale.findUnique({
          where: { id: saleId },
          include: {
            items: { include: { product: true } },
            returns: { include: { items: true } },
            customer: true,
          },
        });
        if (!sale) return { notFound: true as const };

        if (sale.status !== SaleStatus.COMPLETED) {
          throw new ValidationError("Only a completed sale, not a cancelled one, can have a return recorded");
        }

        if (itemsPayload.length === 0) {
          throw new ValidationError("Add at least one item to return");
        }

        // Sum of quantities already returned against each sale item, across
        // every return previously recorded for this sale.
        const alreadyReturnedByItem = new Map<number, Prisma.Decimal>();
        for (const ret of sale.returns) {
          for (const ri of ret.items) {
            const prev = alreadyReturnedByItem.get(ri.saleItemId) ?? new Prisma.Decimal(0);
            alreadyReturnedByItem.set(ri.saleItemId, prev.plus(ri.quantity));
          }
        }

        let goodsValue = new Prisma.Decimal(0);
        const returnItemsData: {
          saleItemId: number;
          productId: number;
          quantity: Prisma.Decimal;
          unitPrice: Prisma.Decimal;
          unitCost: Prisma.Decimal;
          total: Prisma.Decimal;
        }[] = [];

        for (const item of itemsPayload) {
          const saleItem = sale.items.find((si) => si.id === Number(item.sale_item_id));
          if (!saleItem) {
            throw new ValidationError(`Invalid sale item id ${item.sale_item_id} for this sale`);
          }

          const quantity = toDecimal(item.quantity);
          if (quantity.lte(0)) {
            throw new ValidationError("Return quantity must be greater than zero");
          }

          const alreadyReturned = alreadyReturnedByItem.get(saleItem.id) ?? new Prisma.Decimal(0);
          const returnable = toDecimal(saleItem.quantity).minus(alreadyReturned);
          if (quantity.gt(returnable)) {
            throw new ValidationError(
              `Cannot return ${quantity} of '${saleItem.product?.name ?? saleItem.productId}'. Only ${returnable} remaining returnable`
            );
          }

          const lineTotal = quantity.times(saleItem.unitPrice);
          goodsValue = goodsValue.plus(lineTotal);
          returnItemsData.push({
            saleItemId: saleItem.id,
            productId: saleItem.productId,
            quantity,
            unitPrice: saleItem.unitPrice,
            unitCost: saleItem.unitCost,
            total: lineTotal,
          });

          // Track this return's own quantity too, so a payload with duplicate
          // sale_item_id entries can't smuggle in more than what's returnable.
          alreadyReturnedByItem.set(saleItem.id, alreadyReturned.plus(quantity));
        }

        const refundAmount = toDecimal(data.refund_amount);
        if (refundAmount.lt(0)) throw new ValidationError("Refund amount cannot be negative");
        if (refundAmount.gt(goodsValue)) {
          throw new ValidationError(`Refund amount cannot exceed the returned goods value of ${goodsValue.toFixed(2)}`);
        }
        const creditAmount = goodsValue.minus(refundAmount);

        if (creditAmount.gt(0)) {
          if (!sale.customerId || !sale.customer) {
            throw new ValidationError("Cannot credit this return — the sale has no customer to credit");
          }
          const customerDue = toDecimal(sale.customer.previousDue);
          if (creditAmount.gt(customerDue)) {
            throw new ValidationError(
              `Credit amount ${creditAmount.toFixed(2)} exceeds the remaining balance of ${customerDue.toFixed(2)}`
            );
          }
        }

        const returnNo = await generateInvoiceNo("RT", "saleReturn");

        const saleReturn = await tx.saleReturn.create({
          data: {
            returnNo,
            saleId: sale.id,
            customerId: sale.customerId,
            createdById: user.id,
            refundMethod,
            goodsValue,
            refundAmount,
            creditAmount,
            notes: data.notes ?? null,
            items: { create: returnItemsData },
          },
          include: saleReturnInclude,
        });

        // Running stock per product, seeded from the pre-transaction snapshot and
        // carried forward across iterations — a request can return two lines of
        // the same product (it was sold on two separate rows of this invoice),
        // and re-reading sale.items.product each time would use the stale
        // pre-transaction figure for the second line, losing the first line's
        // restock instead of compounding it.
        const runningStock = new Map<number, Prisma.Decimal>();
        for (const item of returnItemsData) {
          const product = sale.items.find((si) => si.productId === item.productId)!.product;
          const currentStock = runningStock.get(item.productId) ?? toDecimal(product.currentStock);
          const newStock = currentStock.plus(item.quantity);
          runningStock.set(item.productId, newStock);
          await tx.product.update({ where: { id: item.productId }, data: { currentStock: newStock } });
          await tx.inventoryLog.create({
            data: {
              productId: item.productId,
              movementType: "RETURN",
              quantityChange: item.quantity,
              stockAfter: newStock,
              referenceType: "sale_return",
              referenceId: saleReturn.id,
              note: "Sale return",
              createdById: user.id,
            },
          });
        }

        if (creditAmount.gt(0) && sale.customerId) {
          const newDue = Prisma.Decimal.max(0, toDecimal(sale.customer!.previousDue).minus(creditAmount));
          await tx.customer.update({ where: { id: sale.customerId }, data: { previousDue: newDue } });
        }

        // Full-vs-partial: every sale item fully returned (across all returns
        // including this one) flips the sale to RETURNED, otherwise it stays
        // COMPLETED — a partial return does not cancel the remaining invoice.
        const fullyReturned = sale.items.every((si) => {
          const returned = alreadyReturnedByItem.get(si.id) ?? new Prisma.Decimal(0);
          return returned.gte(toDecimal(si.quantity));
        });
        if (fullyReturned) {
          await tx.sale.update({ where: { id: sale.id }, data: { status: SaleStatus.RETURNED } });
        }

        return { notFound: false as const, saleReturn, sale };
      });

      if (result.notFound) return notFound(res);
      await logActivity(req, "return_sale", "sale", result.sale.id, result.sale.invoiceNo);
      res.status(201).json({ item: serializeSaleReturn(result.saleReturn, true) });
    } catch (err) {
      if (err instanceof ValidationError) {
        return res.status(400).json({ error: err.message });
      }
      throw err;
    }
  })
);
