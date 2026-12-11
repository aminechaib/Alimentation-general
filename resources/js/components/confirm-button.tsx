import { Button, type ButtonProps } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useState } from 'react';

export function ConfirmButton({
    onConfirm,
    title = 'Confirmer l\'action',
    description = 'Cette action est irréversible. Voulez-vous continuer ?',
    confirmLabel = 'Confirmer',
    children,
    ...buttonProps
}: ButtonProps & {
    onConfirm: () => void;
    title?: string;
    description?: string;
    confirmLabel?: string;
    children: React.ReactNode;
}) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button {...buttonProps} onClick={() => setOpen(true)}>
                {children}
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>{title}</DialogTitle>
                        <DialogDescription>{description}</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setOpen(false)}>
                            Annuler
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() => {
                                setOpen(false);
                                onConfirm();
                            }}
                        >
                            {confirmLabel}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
