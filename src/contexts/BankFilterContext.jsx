import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { onValue } from 'firebase/database';
import { userDataRef } from '../utils/userDb';
import { calculateAccountBalances } from '../utils/analytics';
import { BANKS, getBankById } from '../utils/banks';

const BankFilterContext = createContext({
  selectedBank: 'ALL',
  setSelectedBank: () => {},
  selectedBankObj: null,
  accountBalances: {},
  combinedBalance: 0,
  banks: BANKS
});

export const BankFilterProvider = ({ children }) => {
  const [selectedBank, setSelectedBank] = useState('ALL');
  const [transactions, setTransactions] = useState([]);
  const [accountOffsets, setAccountOffsets] = useState({});
  const [balanceOffset, setBalanceOffset] = useState(0);

  useEffect(() => {
    const unsubTx = onValue(userDataRef('expense_data_history'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        setTransactions(
          Object.keys(data).map((key) => ({
            id: key,
            ...data[key]
          }))
        );
      } else {
        setTransactions([]);
      }
    });

    const unsubSettings = onValue(userDataRef('dashboard_settings'), (snapshot) => {
      if (snapshot.exists()) {
        const s = snapshot.val();
        setAccountOffsets(s.accountOffsets && typeof s.accountOffsets === 'object' ? s.accountOffsets : {});
        setBalanceOffset(typeof s.balanceOffset === 'number' ? s.balanceOffset : 0);
      } else {
        setAccountOffsets({});
        setBalanceOffset(0);
      }
    });

    return () => {
      unsubTx();
      unsubSettings();
    };
  }, []);

  const accountBalances = useMemo(
    () => calculateAccountBalances(transactions, accountOffsets),
    [transactions, accountOffsets]
  );

  const combinedBalance = useMemo(() => {
    const sum = Object.values(accountBalances).reduce((acc, v) => acc + (Number(v) || 0), 0);
    return Number((sum + (balanceOffset || 0)).toFixed(2));
  }, [accountBalances, balanceOffset]);

  const selectedBankObj = useMemo(
    () => (selectedBank !== 'ALL' ? getBankById(selectedBank) : null),
    [selectedBank]
  );

  const value = useMemo(
    () => ({
      selectedBank,
      setSelectedBank,
      selectedBankObj,
      accountBalances,
      combinedBalance,
      banks: BANKS
    }),
    [selectedBank, selectedBankObj, accountBalances, combinedBalance]
  );

  return <BankFilterContext.Provider value={value}>{children}</BankFilterContext.Provider>;
};

export const useBankFilter = () => useContext(BankFilterContext);
