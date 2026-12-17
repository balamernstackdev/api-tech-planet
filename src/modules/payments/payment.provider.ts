export interface PaymentProvider {
  /**
   * Create a payment intent or order on the provider side.
   * Returns a provider-specific payload (e.g. razorpay order_id or stripe client_secret).
   */
  createPayment(orderId: string, amount: number, currency: string): Promise<any>;

  /**
   * Verify the authenticity of a webhook request.
   */
  verifyWebhook(payload: any, signature: string): boolean;

  /**
   * Process the webhook payload and extract standard fields.
   */
  processWebhook(payload: any): Promise<{
    providerOrderId?: string;
    providerPaymentId: string;
    status: 'PAID' | 'FAILED' | 'PENDING';
    amount: number;
    currency: string;
    metadata?: any;
  }>;
}

// A mock provider for COD or testing
export class MockPaymentProvider implements PaymentProvider {
  async createPayment(orderId: string, amount: number, currency: string): Promise<any> {
    return {
      providerOrderId: `mock_order_${orderId}`,
      amount,
      currency
    };
  }

  verifyWebhook(_payload: any, _signature: string): boolean {
    // In mock, always valid
    return true;
  }

  async processWebhook(payload: any): Promise<any> {
    return {
      providerPaymentId: `mock_txn_${Date.now()}`,
      status: payload.status === 'success' ? 'PAID' : 'FAILED',
      amount: payload.amount,
      currency: payload.currency
    };
  }
}
