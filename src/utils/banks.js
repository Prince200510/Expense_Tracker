export const BANKS = [
  {
    id: 'sbi',
    name: 'State Bank of India',
    shortName: 'SBI',
    icon: '/banks/sbi.svg'
  },
  {
    id: 'indian_bank',
    name: 'Indian Bank',
    shortName: 'Indian Bank',
    icon: '/banks/indian_bank.png'
  },
  {
    id: 'ippb',
    name: 'India Post Payments Bank',
    shortName: 'IPPB',
    icon: '/banks/ippb.png'
  },
  {
    id: 'dop',
    name: 'Department of Posts',
    shortName: 'DOP',
    icon: '/banks/dop.png'
  }
];

export const getBankById = (bankId) => {
  if (!bankId) return null;
  return BANKS.find((b) => b.id === bankId) || null;
};
