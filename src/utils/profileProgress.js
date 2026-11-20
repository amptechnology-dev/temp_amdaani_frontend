export const getProfileProgress = data => {
    if (!data) return 0;
    try {
      const store = data.store || {};
      const address = store.address || {};
      const bankDetails = store.bankDetails || {};
      const settings = store.settings || {};

      const fields = [
        data.name,
        data.email,
        data.phone,

        store.name,
        store.gstNumber,
        store.contactNo,
        store.email,
        store.tagline,

        address.street,
        address.city,
        address.state,
        address.country,
        address.postalCode,

        bankDetails.bankName,
        bankDetails.accountNo,
        bankDetails.holderName,
        bankDetails.ifsc,
        bankDetails.branch,
        bankDetails.upiId,

        settings.invoicePrefix,
        settings.invoiceTerms,
        settings.invoiceStartNumber,
      ];

      const total = fields.length;
      const filled = fields.filter(f => f && f.toString().trim() !== '').length;
      const percent = Math.round((filled / total) * 100);

      return percent;
    } catch (error) {
      return 0;
    }
  };

