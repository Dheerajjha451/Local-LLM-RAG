import { NextResponse } from 'next/server';
export class AppError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function errorResponse(error: unknown, status = 500) {
  console.error(error);
  return NextResponse.json(
    { error: error instanceof Error ? error.message : 'Something went wrong.' },
    { status: error instanceof AppError ? error.status : status },
  );
}
