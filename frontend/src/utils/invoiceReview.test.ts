import { describe, expect, it } from 'vitest';
import { initialInvoiceReviewState, invoiceReviewReducer } from './invoiceReview';

describe('invoice review draft', () => {
  it('keeps extracted items when the review is dismissed', () => {
    const open = invoiceReviewReducer(initialInvoiceReviewState, {
      type: 'open', items: [{ name: 'Café', price: 12.5 }],
    });

    const dismissed = invoiceReviewReducer(open, { type: 'dismiss' });
    expect(dismissed).toEqual({
      items: [{ name: 'Café', price: 12.5 }],
      isOpen: false,
    });
    expect(invoiceReviewReducer(dismissed, { type: 'open', items: dismissed.items }).isOpen).toBe(true);
  });

  it('clears the draft only after explicit discard', () => {
    const open = invoiceReviewReducer(initialInvoiceReviewState, {
      type: 'open', items: [{ name: 'Café', price: 12.5 }],
    });

    expect(invoiceReviewReducer(open, { type: 'discard' })).toEqual(initialInvoiceReviewState);
  });
});
