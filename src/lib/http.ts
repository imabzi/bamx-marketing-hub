import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { Prisma } from '@/generated/prisma/client';

/** An error whose message is safe to show to the user. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what = 'Publication') => new ApiError(404, 'not_found', `${what} not found.`);

export function errorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: { code: error.code, message: error.message } }, { status: error.status });
  }
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    const field = issue?.path.join('.');
    return NextResponse.json(
      { error: { code: 'invalid_input', message: issue ? `${field ? `${field}: ` : ''}${issue.message}` : 'Invalid input.', field } },
      { status: 400 },
    );
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return NextResponse.json({ error: { code: 'conflict', message: 'That value is already in use.' } }, { status: 409 });
  }
  console.error('[api] unexpected error', error);
  return NextResponse.json(
    { error: { code: 'server_error', message: 'Something went wrong on the server. Please try again.' } },
    { status: 500 },
  );
}

type Context = { params: Promise<Record<string, string>> };

/** Wraps a route handler with consistent JSON error handling. */
export function route<C extends Context = Context>(handler: (request: Request, context: C) => Promise<Response>) {
  return async (request: Request, context: C) => {
    try {
      return await handler(request, context);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export async function readJson(request: Request) {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, 'invalid_json', 'The request body is not valid JSON.');
  }
}
