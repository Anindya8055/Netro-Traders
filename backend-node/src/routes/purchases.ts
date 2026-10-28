import { Router } from "express";
import { Prisma, PurchaseStatus } from "@prisma/client";
import { prisma } from "../prisma";
import { loginRequired, rolesRequired, currentUser } from "../middleware/auth";
import { logActivity } from "../utils/activity";
import { serializePurchase } from "../serializers";
import { notFound } from "../utils/notFound";
import { getPagination, buildMeta } from "../utils/pagination";
import { wrapAsync } from "../utils/wrapAsync";
import { toDecimal, ValidationError } from "../utils/money";
import { generateInvoiceNo } from "../utils/invoiceNumber";
import { paymentMethodFromApi, isValidPaymentMethod } from "../utils/enums";
import { buildInvoicePdf } from "../utils/pdf";

export const purchasesRouter = Router();

const purchaseInclude = {
  items: { include: { product: true } },
  supplier: true,
  createdBy: true,
} satisfies Prisma.PurchaseInclude;

purchasesRouter.get(
  "",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const where: Prisma.PurchaseWhereInput = {};
    const supplierId = req.query.supplier_id ? Number(req.query.supplier_id) : undefined;
    if (supplierId) where.supplierId = supplierId;

    const dateFrom = req.query.date_from as string | undefined;
    const dateTo = req.query.date_to as string | undefined;
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
    }

    const { page, pageSize, skip, take } = getPagination(req);
    const [items, total] = await Promise.all([
      prisma.purchase.findMany({ where, include: purchaseInclude, orderBy: { createdAt: "desc" }, skip, take }),
      prisma.purchase.count({ where }),
    ]);
    res.json({ items: items.map((p) => serializePurchase(p, false)), meta: buildMeta(page, pageSize, total) });
  })
);

purchasesRouter.get(
  "/:id",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const purchase = await prisma.purchase.findUnique({ where: { id: Number(req.params.id) }, include: purchaseInclude });
    if (!purchase) return notFound(res);
    res.json({ item: serializePurchase(purchase, true) });
  })
);

purchasesRouter.get(
  "/:id/pdf",
  loginRequired(),
  wrapAsync(async (req, res) => {
    const purchase = await prisma.purchase.findUnique({ where: { id: Number(req.params.id) }, include: purchaseInclude });
    if (!purchase) return notFound(res);
    const settings = await prisma.settings.findUnique({ where: { id: 1 } });

    const pdfBuffer = await buildInvoicePdf({
      documentLabel: "Purchase Invoice",
      invoiceNo: purchase.invoiceNo,
      createdAt: purchase.createdAt,
      partyLabel: "Supplier",
      partyName: purchase.supplier ? `${purchase.supplier.name} (${purchase.supplier.mobile})` : "-",
      extraInfo: [
        ["Recorded by", purchase.createdBy ? purchase.createdBy.fullName : "-"],
        ["Payment Method", titleCase(purchase.paymentMethod.replace("_", " "))],
      ],
      items: purchase.items.map((i) => ({
        productName: i.product?.name ?? null,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        discount: i.discount,
        vat: i.vat,
        total: i.total,
      })),
      subtotal: purchase.subtotal,
      discountTotal: purchase.discountTotal,
      vatTotal: purchase.vatTotal,
      previousDue: purchase.previousDue,
      grandTotal: purchase.grandTotal,
      amountPaid: purchase.amountPaid,
      amountDue: purchase.amountDue,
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
    res.setHeader("Content-Disposition", `attachment; filename=${purchase.invoiceNo}.pdf`);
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

purchasesRouter.post(
  "",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const data = req.body || {};
    const supplierId = data.supplier_id;
    const itemsPayload: ItemPayload[] = data.items || [];
    const user = (await currentUser(req))!;

    if (!supplierId) return res.status(400).json({ error: "Supplier is required" });

    const supplier = await prisma.supplier.findUnique({ where: { id: Number(supplierId) } });
    if (!supplier) return res.status(400).json({ error: "Invalid supplier" });

    // A purchase with no items is a pure payment against the supplier's
    // balance — the "Due Payment" flow when they're owed money, or an
    // advance when they aren't (which pushes the balance into credit).
    const isDuePayment = itemsPayload.length === 0;

    if (data.payment_method !== undefined && !isValidPaymentMethod(String(data.payment_method))) {
      return res.status(400).json({ error: "Invalid payment method" });
    }
    const paymentMethod = paymentMethodFromApi(String(data.payment_method || "cash"));

    try {
      const result = await prisma.$transaction(async (tx) => {
        const productIds = itemsPayload.map((i) => Number(i.product_id));
        const products = productIds.length > 0 ? await tx.product.findMany({ where: { id: { in: productIds } } }) : [];
        const productMap = new Map(products.map((p) => [p.id, p]));

        let subtotal = new Prisma.Decimal(0);
        let discountTotal = new Prisma.Decimal(0);
        let vatTotal = new Prisma.Decimal(0);
        let itemsTotal = new Prisma.Decimal(0);
        const purchaseItemsData: {
          productId: number;
          quantity: Prisma.Decimal;
          unitPrice: Prisma.Decimal;
          discount: Prisma.Decimal;
          vat: Prisma.Decimal;
          total: Prisma.Decimal;
        }[] = [];

        for (const item of itemsPayload) {
          const product = productMap.get(Number(item.product_id));
          if (!product) throw new ValidationError(`Invalid product id ${item.product_id}`);

          const quantity = toDecimal(item.quantity);
          const unitPrice = toDecimal(item.unit_price);
          const discount = toDecimal(item.discount ?? 0);
          const vat = toDecimal(item.vat ?? 0);

          if (quantity.lte(0)) throw new ValidationError("Quantity must be greater than zero");
          if (unitPrice.lte(0)) throw new ValidationError("Unit price must be greater than zero");
          if (discount.lt(0) || vat.lt(0)) throw new ValidationError("Discount and VAT cannot be negative");

          const lineSubtotal = quantity.times(unitPrice);
          const lineTotal = lineSubtotal.minus(discount).plus(vat);
          subtotal = subtotal.plus(lineSubtotal);
          discountTotal = discountTotal.plus(discount);
          vatTotal = vatTotal.plus(vat);
          itemsTotal = itemsTotal.plus(lineTotal);

          purchaseItemsData.push({ productId: product.id, quantity, unitPrice, discount, vat, total: lineTotal });
        }

        // The supplier's existing balance carries forward into this
        // invoice, same carry-forward model used for customer sales.
        const carriedDue = toDecimal(supplier.previousDue);
        const grandTotal = itemsTotal.plus(carriedDue);

        const amountPaid =
          data.amount_paid !== undefined && data.amount_paid !== null ? toDecimal(data.amount_paid) : Prisma.Decimal.max(0, grandTotal);
        if (amountPaid.lt(0)) throw new ValidationError("Amount paid cannot be negative");
        if (isDuePayment && amountPaid.lte(0)) {
          throw new ValidationError("Enter an amount to pay towards the due, or as an advance");
        }
        // Deliberately not clamped at zero: paying more than the grand total
        // pushes the balance negative, i.e. into supplier credit — money the
        // supplier now owes back to this business, applied automatically
        // against their next purchase instead of vanishing from the books.
        const amountDue = grandTotal.minus(amountPaid);

        let notes: string | null = data.notes ?? null;
        if (isDuePayment && !notes) {
          notes = carriedDue.gt(0) ? "Due clearance payment" : "Advance payment to supplier";
        }

        const invoiceNo = await generateInvoiceNo("PO", "purchase");

        const purchase = await tx.purchase.create({
          data: {
            invoiceNo,
            supplierId: supplier.id,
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
            items: { create: purchaseItemsData },
          },
          include: purchaseInclude,
        });

        // Live balance: overwritten (not accumulated) after each purchase.
        await tx.supplier.update({ where: { id: supplier.id }, data: { previousDue: amountDue } });

        for (const item of purchaseItemsData) {
          const product = productMap.get(item.productId)!;
          const newStock = toDecimal(product.currentStock).plus(item.quantity);
          await tx.product.update({
            where: { id: item.productId },
            data: {
              currentStock: newStock,
              // Last-cost: the catalog's purchase price tracks whatever was
              // actually paid most recently, so future sales snapshot COGS
              // against the real current cost instead of a stale listed
              // price that silently drifts from what the shop is paying.
              purchasePrice: item.unitPrice,
            },
          });
          await tx.inventoryLog.create({
            data: {
              productId: item.productId,
              movementType: "PURCHASE",
              quantityChange: item.quantity,
              stockAfter: newStock,
              referenceType: "purchase",
              referenceId: purchase.id,
              createdById: user.id,
            },
          });
        }

        return purchase;
      });

      await logActivity(req, "create_purchase", "purchase", result.id, result.invoiceNo);
      res.status(201).json({ item: serializePurchase(result, true) });
    } catch (err) {
      if (err instanceof ValidationError) {
        return res.status(400).json({ error: err.message });
      }
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return res.status(409).json({ error: "Could not save purchase, please retry" });
      }
      throw err;
    }
  })
);

purchasesRouter.post(
  "/:id/cancel",
  rolesRequired("ADMIN"),
  wrapAsync(async (req, res) => {
    const id = Number(req.params.id);
    const user = (await currentUser(req))!;

    try {
      const result = await prisma.$transaction(async (tx) => {
        const purchase = await tx.purchase.findUnique({ where: { id }, include: { items: { include: { product: true } } } });
        if (!purchase) return { notFound: true as const };
        if (purchase.status !== PurchaseStatus.COMPLETED) {
          throw new ValidationError("Only completed purchases can be cancelled");
        }

        // Cancelling rewinds the supplier's live balance to what it was
        // before this invoice. That's only safe if no newer completed
        // purchase exists for this supplier — otherwise that later invoice's
        // carried-forward due (based on this one) would be stale, and
        // rewinding here would corrupt the supplier's current balance
        // rather than fix it.
        const newerPurchase = await tx.purchase.findFirst({
          where: { supplierId: purchase.supplierId, status: PurchaseStatus.COMPLETED, createdAt: { gt: purchase.createdAt } },
        });
        if (newerPurchase) {
          throw new ValidationError(
            `Cannot cancel — ${newerPurchase.invoiceNo} is a newer invoice for this supplier and carries a balance forward from this one. Cancel that invoice first.`
          );
        }

        // Reversing a purchase pulls the received goods back out of stock,
        // which is impossible if they have since been sold. Check every line
        // before mutating anything so a rejection leaves no partial reversal.
        const shortfalls: string[] = [];
        for (const item of purchase.items) {
          const remaining = toDecimal(item.product.currentStock).minus(toDecimal(item.quantity));
          if (remaining.lt(0)) {
            shortfalls.push(`${item.product.name} (short by ${remaining.negated().toString()})`);
          }
        }
        if (shortfalls.length > 0) {
          throw new ValidationError(
            `Cannot cancel — these goods have already been sold, so stock would go negative: ${shortfalls.join(", ")}.`
          );
        }

        for (const item of purchase.items) {
          const newStock = toDecimal(item.product.currentStock).minus(toDecimal(item.quantity));
          await tx.product.update({ where: { id: item.productId }, data: { currentStock: newStock } });
          await tx.inventoryLog.create({
            data: {
              productId: item.productId,
              movementType: "ADJUSTMENT",
              quantityChange: toDecimal(item.quantity).negated(),
              stockAfter: newStock,
              referenceType: "purchase",
              referenceId: purchase.id,
              note: "Purchase cancelled",
              createdById: user.id,
            },
          });
        }

        await tx.supplier.update({ where: { id: purchase.supplierId }, data: { previousDue: purchase.previousDue } });

        const updated = await tx.purchase.update({
          where: { id },
          data: { status: PurchaseStatus.CANCELLED },
          include: purchaseInclude,
        });
        return { notFound: false as const, purchase: updated };
      });

      if (result.notFound) return notFound(res);
      await logActivity(req, "cancel_purchase", "purchase", result.purchase.id, result.purchase.invoiceNo);
      res.json({ item: serializePurchase(result.purchase, true) });
    } catch (err) {
      if (err instanceof ValidationError) {
        return res.status(400).json({ error: err.message });
      }
      throw err;
    }
  })
);
