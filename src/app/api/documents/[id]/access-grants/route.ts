import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/auth";
import { createDocumentAccessHandlers } from "@/lib/document-access-api";

export const runtime = "nodejs";
const handlers = createDocumentAccessHandlers({ requireSession, prisma });
export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
