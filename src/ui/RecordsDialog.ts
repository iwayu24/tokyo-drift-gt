// Native modal semantics keep the game's other buttons out of the tab order.
export class RecordsDialog {
  private trigger: HTMLElement | null = null;

  constructor(
    private readonly dialog: HTMLDialogElement,
    private readonly onOpen?: () => void,
    private readonly onClose?: () => void,
  ) {
    // Don't let game shortcuts consume arrows, Space, or Enter in the dialog.
    dialog.addEventListener('keydown', (event) => event.stopPropagation());
    dialog.addEventListener('keyup', (event) => event.stopPropagation());
    dialog.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('[data-records-close]')) {
        this.close();
        return;
      }
      // A backdrop click targets the dialog itself, as does its inner padding.
      if (event.target !== dialog) return;
      const { left, right, top, bottom } = dialog.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right ||
          event.clientY < top || event.clientY > bottom) {
        this.close();
      }
    });
    // Native Escape and explicit close() both dispatch close asynchronously.
    dialog.addEventListener('close', () => {
      if (dialog.open) return; // Already reopened before the previous close event.
      this.trigger?.focus({ preventScroll: true });
      this.trigger = null;
      this.onClose?.();
    });
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  open(trigger: HTMLElement): void {
    if (this.isOpen) return;
    this.trigger = trigger;
    this.onOpen?.();
    this.dialog.showModal();
  }

  close(): void {
    if (this.isOpen) this.dialog.close();
  }
}
