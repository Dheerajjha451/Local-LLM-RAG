'use client';

import { MailCheck } from 'lucide-react';
import { Button } from '@/components/atoms/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

export function EmailConfirmationDialog({
  email,
  open,
  onOpenChange,
}: {
  email: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <div className="dialog-icon">
          <MailCheck size={22} />
        </div>
        <DialogTitle className="dialog-title">Confirm your email</DialogTitle>
        <DialogDescription className="dialog-description">
          We sent a confirmation link to <b>{email}</b>. Open the link, then return here and sign
          in.
        </DialogDescription>
        <DialogClose asChild>
          <Button className="dialog-button">I understand</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
