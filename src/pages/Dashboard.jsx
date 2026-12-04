import React, { useState, useEffect } from 'react';
import { onValue, remove, update } from "firebase/database";
import { userDataRef } from '../utils/userDb';
import {
    calculateAnalytics,
    calculateAccountBalances,
    parseTxDate,
    filterTransactionsByPeriod
} from '../utils/analytics';
import { BANKS } from '../utils/banks';
import DesktopView from '../components/Dashboard/DesktopView';
import MobileView from '../components/Dashboard/MobileView';
import QuickAddModal from '../components/Dashboard/QuickAddModal';
import DashboardSkeleton from '../components/Dashboard/DashboardSkeleton';
import { useBankFilter } from '../contexts/BankFilterContext';
import Swal from 'sweetalert2';

const Dashboard = () => {
    const { selectedBank, setSelectedBank } = useBankFilter();
    const [allTransactions, setAllTransactions] = useState([]);
    const [timeFilter, setTimeFilter] = useState('6M');
    const [hasAutoPickedFilter, setHasAutoPickedFilter] = useState(false);
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [isLoaded, setIsLoaded] = useState(false);
    const [balanceOffset, setBalanceOffset] = useState(0);
    const [accountOffsets, setAccountOffsets] = useState({});
    const [budgetCap, setBudgetCap] = useState(3000);
    const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
    const [quickModalInitialType, setQuickModalInitialType] = useState('transfer');

    const transactions = React.useMemo(() => filterTransactionsByPeriod(allTransactions, timeFilter), [allTransactions, timeFilter]);
    const analytics = React.useMemo(() => calculateAnalytics(transactions), [transactions]);
    const allTimeBalance = React.useMemo(() => calculateAnalytics(allTransactions)?.totalNetWorth || 0, [allTransactions]);
    const rawAccountBalances = React.useMemo(() => calculateAccountBalances(allTransactions), [allTransactions]);

    useEffect(() => {
        const expenseDataRef = userDataRef('expense_data_history');
        const unsubscribe = onValue(expenseDataRef, (snapshot) => {
            if (snapshot.exists()) {
                const data = snapshot.val();
                const expenseList = Object.keys(data).map(key => ({
                    id: key,
                    ...data[key]
                }));
                expenseList.forEach(tx => {
                    if (tx.purpose === 'Auto System Saved') {
                        remove(userDataRef('expense_data_history/' + tx.id));
                    }
                });
                const cleanList = expenseList.filter(tx => tx.purpose !== 'Auto System Saved');
                setAllTransactions(cleanList.reverse());
                setIsLoaded(true);

                // If account only has 1 active month of data, default Overview trend to 30D (that active month)
                setHasAutoPickedFilter((alreadySet) => {
                    if (!alreadySet && cleanList.length > 0) {
                        const uniqueMonths = new Set(
                            cleanList
                                .filter((tx) => tx.date)
                                .map((tx) => {
                                    const d = parseTxDate(tx.date);
                                    return `${d.getFullYear()}-${d.getMonth()}`;
                                })
                        );
                        if (uniqueMonths.size <= 1) {
                            setTimeFilter('30D');
                        }
                    }
                    return true;
                });


            } else {
                setAllTransactions([]);
                setIsLoaded(true);
            }
        });

        const settingsRef = userDataRef('dashboard_settings');
        const unsubscribeSettings = onValue(settingsRef, (snapshot) => {
            if (snapshot.exists()) {
                const settings = snapshot.val();
                setBalanceOffset(typeof settings.balanceOffset === 'number' ? settings.balanceOffset : 0);
                setAccountOffsets(
                    settings.accountOffsets && typeof settings.accountOffsets === 'object'
                        ? settings.accountOffsets
                        : {}
                );
                setBudgetCap(typeof settings.monthlyBudgetCap === 'number' ? settings.monthlyBudgetCap : 3000);
            } else {
                setBalanceOffset(0);
                setAccountOffsets({});
                setBudgetCap(3000);
            }
        });

        return () => {
            unsubscribe();
            unsubscribeSettings();
        };
    }, []);

    const showToast = (title, text, icon = 'success') => {
        Swal.fire({
            title,
            text,
            icon,
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 2500,
            timerProgressBar: true
        });
    };

    const handleUpdateBalance = async (targetBalance) => {
        const numericTarget = Number(targetBalance);
        if (Number.isNaN(numericTarget)) return;
        const accountOffsetsSum = Object.values(accountOffsets || {}).reduce(
            (sum, v) => sum + (Number(v) || 0),
            0
        );
        const newOffset = Number((numericTarget - allTimeBalance - accountOffsetsSum).toFixed(2));
        try {
            await update(userDataRef('dashboard_settings'), { balanceOffset: newOffset });
            showToast('Total Balance Updated', `Balance set to ₹${numericTarget.toLocaleString('en-IN')}`);
        } catch (error) {
            console.error('Failed to update balance:', error);
            showToast('Error', 'Could not update total balance in Firebase', 'error');
        }
    };

    const handleUpdateAccountBalances = async (targetBalancesMap) => {
        if (!targetBalancesMap || typeof targetBalancesMap !== 'object') return;
        const nextOffsets = {};
        let combinedTotal = 0;

        BANKS.forEach((bank) => {
            const rawVal = Number(rawAccountBalances[bank.id] || 0);
            const targetVal = Number(targetBalancesMap[bank.id]);
            const safeTarget = Number.isNaN(targetVal) ? rawVal : targetVal;
            const offset = Number((safeTarget - rawVal).toFixed(2));
            if (offset !== 0) {
                nextOffsets[bank.id] = offset;
            }
            combinedTotal += safeTarget;
        });

        try {
            await update(userDataRef('dashboard_settings'), {
                accountOffsets: nextOffsets,
                balanceOffset: 0
            });
            showToast(
                'Bank Balances Saved',
                `Combined balance across accounts: ₹${Number(combinedTotal.toFixed(2)).toLocaleString('en-IN')}`
            );
        } catch (error) {
            console.error('Failed to update account balances:', error);
            showToast('Error', 'Could not save bank balances to Firebase', 'error');
        }
    };

    const handleResetBalance = async () => {
        const result = await Swal.fire({
            title: 'Reset All Transactions & Balance?',
            text: 'This will delete all transactions and budget allocations from Firebase and reset your Total Balance to ₹0. Your user login data will be kept safe.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#ba1a1a',
            cancelButtonColor: '#76777d',
            confirmButtonText: 'Yes, reset everything'
        });
        if (!result.isConfirmed) return;

        try {
            await Promise.all([
                remove(userDataRef('expense_data_history')),
                remove(userDataRef('budget_allocations')),
                update(userDataRef('dashboard_settings'), { balanceOffset: 0, accountOffsets: {} })
            ]);
            showToast('Database Reset', 'All transactions removed and Total Balance reset to ₹0');
        } catch (error) {
            console.error('Failed to reset database:', error);
            showToast('Error', 'Could not reset data in Firebase', 'error');
        }
    };

    const handleSyncBalance = async () => {
        try {
            await update(userDataRef('dashboard_settings'), { balanceOffset: 0, accountOffsets: {} });
            showToast('Balances Synced', 'All bank balances restored to transaction history totals');
        } catch (error) {
            console.error('Failed to sync balance:', error);
            showToast('Error', 'Could not sync balance in Firebase', 'error');
        }
    };

    const handleUpdateBudgetCap = async (newCap) => {
        const numericCap = Number(newCap);
        if (Number.isNaN(numericCap) || numericCap < 0) return;
        try {
            await update(userDataRef('dashboard_settings'), { monthlyBudgetCap: numericCap });
            showToast('Budget Updated', `Monthly budget cap set to ₹${numericCap.toLocaleString('en-IN')}`);
        } catch (error) {
            console.error('Failed to update budget cap:', error);
            showToast('Error', 'Could not update budget cap in Firebase', 'error');
        }
    };

    const handleRecategorize = async (tx, newCategory) => {
        const trimmed = (newCategory || '').trim();
        if (!tx || !tx.id || !trimmed || trimmed === tx.category) return;
        const existingHistory = Array.isArray(tx.correction_history) ? tx.correction_history : [];
        const nextHistory = [
            ...existingHistory,
            {
                timestamp: new Date().toISOString(),
                reason: `Recategorized from ${tx.category || 'General'} to ${trimmed}`,
                previous: { category: tx.category || 'General' }
            }
        ];
        try {
            await update(userDataRef('expense_data_history/' + tx.id), {
                category: trimmed,
                correction_history: nextHistory
            });
            showToast('Category Updated', `${tx.purpose || 'Transaction'} moved to ${trimmed}`);
        } catch (error) {
            console.error('Failed to recategorize transaction:', error);
            showToast('Error', 'Could not update category', 'error');
        }
    };

    const handleOpenQuickTransfer = () => {
        setQuickModalInitialType('transfer');
        setIsTransferModalOpen(true);
    };

    if (!isLoaded) {
        return <DashboardSkeleton />;
    }

    const viewProps = {
        allTransactions,
        transactions,
        analytics,
        timeFilter,
        setTimeFilter,
        selectedDate,
        setSelectedDate,
        selectedBank,
        setSelectedBank,
        balanceOffset,
        accountOffsets,
        budgetCap,
        onUpdateBalance: handleUpdateBalance,
        onUpdateAccountBalances: handleUpdateAccountBalances,
        onResetBalance: handleResetBalance,
        onSyncBalance: handleSyncBalance,
        onUpdateBudgetCap: handleUpdateBudgetCap,
        onRecategorize: handleRecategorize,
        onOpenTransfer: handleOpenQuickTransfer
    };

    return (
        <>
            <div className="hidden md:flex w-full h-full">
                <DesktopView {...viewProps} />
            </div>
            <div className="flex md:hidden w-full h-full">
                <MobileView {...viewProps} />
            </div>
            <QuickAddModal
                isOpen={isTransferModalOpen}
                onClose={() => setIsTransferModalOpen(false)}
                initialType={quickModalInitialType}
                defaultBankId={selectedBank !== 'ALL' ? selectedBank : 'indian_bank'}
            />
        </>
    );
};

export default Dashboard;