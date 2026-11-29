export interface InvoiceReviewItem {
  name: string;
  price: number;
}

export interface InvoiceReviewState {
  items: InvoiceReviewItem[];
  isOpen: boolean;
}

export type InvoiceReviewAction =
  | { type: 'open'; items: InvoiceReviewItem[] }
  | { type: 'dismiss' }
  | { type: 'discard' }
  | { type: 'update'; index: number; values: Partial<InvoiceReviewItem> };

export const initialInvoiceReviewState: InvoiceReviewState = { items: [], isOpen: false };

export function invoiceReviewReducer(
  state: InvoiceReviewState,
  action: InvoiceReviewAction,
): InvoiceReviewState {
  switch (action.type) {
    case 'open':
      return { items: action.items, isOpen: true };
    case 'dismiss':
      return { ...state, isOpen: false };
    case 'discard':
      return initialInvoiceReviewState;
    case 'update':
      return {
        ...state,
        items: state.items.map((item, index) => index === action.index ? { ...item, ...action.values } : item),
      };
  }
}
