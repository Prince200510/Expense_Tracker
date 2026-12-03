export const BANKS = [
  {
    id: 'sbi',
    name: 'State Bank of India',
    shortName: 'SBI',
    kind: 'bank',
    icon: '/banks/sbi.svg'
  },
  {
    id: 'indian_bank',
    name: 'Indian Bank',
    shortName: 'Indian Bank',
    kind: 'bank',
    icon: '/banks/indian_bank.png'
  },
  {
    id: 'ippb',
    name: 'India Post Payments Bank',
    shortName: 'IPPB',
    kind: 'bank',
    icon: '/banks/ippb.png'
  },
  {
    id: 'dop',
    name: 'Department of Posts',
    shortName: 'DOP',
    kind: 'bank',
    icon: '/banks/dop.png'
  },
  {
    id: 'cash_wallet',
    name: 'Cash Wallet',
    shortName: 'Cash Wallet',
    kind: 'wallet',
    icon: '/banks/cash_wallet.svg'
  },
  {
    id: 'credit_card',
    name: 'Credit Card',
    shortName: 'Credit Card',
    kind: 'card',
    icon: '/banks/credit_card.svg'
  }
];

export const getBankById = (bankId) => {
  if (!bankId) return null;
  return BANKS.find((b) => b.id === bankId) || null;
};
