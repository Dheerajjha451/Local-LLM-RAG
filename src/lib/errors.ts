import { NextResponse } from 'next/server';
export function errorResponse(error: unknown, status = 500) {
  console.error(error);
  return NextResponse.json(
    { error: error instanceof Error ? error.message : 'Something went wrong.' },
    { status },
  );
}
