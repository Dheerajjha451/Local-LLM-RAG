'use client';

import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/atoms/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { Document } from '@/types';

export function DeleteSourceDialog({
  source,
  onOpenChange,
  onConfirm,
  isDeleting,
}: {
  source: Document | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isDeleting: boolean;
}) {
  return (
    <AlertDialog open={Boolean(source)} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <div className="dialog-icon dialog-danger">
          <AlertTriangle size={22} />
        </div>
        <AlertDialogTitle className="dialog-title">Delete document?</AlertDialogTitle>
        <AlertDialogDescription className="dialog-description">
          This removes <b>{source?.name}</b>, its chunks, and its access grants. This cannot be
          undone.
        </AlertDialogDescription>
        <div className="dialog-actions">
          <AlertDialogCancel asChild>
            <Button variant="secondary" disabled={isDeleting}>
              Cancel
            </Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button className="button-danger" disabled={isDeleting} onClick={onConfirm}>
              {isDeleting ? 'Deleting…' : 'Delete document'}
            </Button>
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
