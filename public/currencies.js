export const currencies = Object.freeze({
  USD: { name: 'US Dollar', decimals: 2 },
  IDR: { name: 'Indonesian Rupiah', decimals: 2 },
  EUR: { name: 'Euro', decimals: 2 },
  GBP: { name: 'British Pound', decimals: 2 },
  CNY: { name: 'Chinese Yuan', decimals: 2 },
  VND: { name: 'Vietnamese Dong', decimals: 0 },
  RUB: { name: 'Russian Ruble', decimals: 2 },
  JPY: { name: 'Japanese Yen', decimals: 0 },
  USDT: { name: 'Tether', decimals: 6 },
});

export const isCryptoCurrency = code => code === 'USDT';
