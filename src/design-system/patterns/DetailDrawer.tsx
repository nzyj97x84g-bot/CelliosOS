/**
 * Purpose:
 *   Wraps the base drawer for standardized detail-sidepanel usage.
 *
 * Architecture:
 *   Design-system pattern layer.
 *
 * Notes:
 *   Acts as semantic alias around Drawer primitive.
 */
import type { ReactNode } from "react";
import { Drawer } from "@/src/design-system/components/Drawer";

type DetailDrawerProps = {
  open: boolean;
  title?: string;
  children: ReactNode;
  onClose?: () => void;
};

export function DetailDrawer({ open, title, children, onClose }: DetailDrawerProps) {
  return (
    <Drawer open={open} title={title} onClose={onClose}>
      {children}
    </Drawer>
  );
}

