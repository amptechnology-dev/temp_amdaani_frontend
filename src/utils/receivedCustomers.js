export function mapReceivedCustomers(docs, customers) {
  return docs.map(doc => {
    const customer = customers.find(item => item.id === doc._id);
    return {
      ...customer,
      ...doc,
      id: doc._id,
      customerId: doc._id,
      name: String(doc.name ?? customer?.name ?? ''),
      mobile: String(doc.mobile ?? customer?.mobile ?? ''),
      totalInvoices: customer?.totalInvoices,
      totalReceived: Number(doc.totalAmount) || 0,
      paymentCount: Number(doc.paymentCount) || 0,
      cancelledCount: Number(doc.cancelledCount) || 0,
    };
  });
}

export function filterReceivedCustomers(customers, searchQuery) {
  const query = String(searchQuery ?? '').trim().toLowerCase();
  return customers.filter(customer =>
    String(customer.name ?? '').toLowerCase().includes(query) ||
    String(customer.mobile ?? '').includes(query),
  );
}

export async function fetchReceivedCustomers(api) {
  const docs = [];
  let page = 1;
  let totalPages = 1;
  do {
    const response = await api.get('/invoice/due-received/customers', { params: { page, limit: 100 } });
    if (!response.success || !Array.isArray(response.data?.docs)) {
      throw new Error(response.message || 'Unable to load received payments.');
    }
    docs.push(...response.data.docs);
    totalPages = Number(response.data.totalPages) || 1;
    page += 1;
  } while (page <= totalPages);
  return [...new Map(docs.map(doc => [doc._id, doc])).values()];
}
