import type { Request } from "express";
import { config } from "../config";

export interface PaginationParams {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
}

export interface PaginationMeta {
  page: number;
  page_size: number;
  total_items: number;
  total_pages: number;
}

export function getPagination(req: Request): PaginationParams {
  let page = parseInt(String(req.query.page ?? "1"), 10);
  if (!Number.isFinite(page) || page < 1) page = 1;

  let pageSize = parseInt(String(req.query.page_size ?? config.pageSizeDefault), 10);
  if (!Number.isFinite(pageSize)) pageSize = config.pageSizeDefault;
  pageSize = Math.max(1, Math.min(pageSize, config.pageSizeMax));

  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function buildMeta(page: number, pageSize: number, totalItems: number): PaginationMeta {
  return {
    page,
    page_size: pageSize,
    total_items: totalItems,
    total_pages: Math.max(1, Math.ceil(totalItems / pageSize)),
  };
}
