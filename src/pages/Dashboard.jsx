import React, { useState, useEffect } from 'react';
import { ref, onValue, remove, update } from "firebase/database";
import { database } from '../services/firebase';
import { calculateAnalytics, parseTxDate, filterTransactionsByPeriod } from '../utils/analytics';
import DesktopView from '../components/Dashboard/DesktopView';
import MobileView from '../components/Dashboard/MobileView';
import DashboardSkeleton from '../components/Dashboard/DashboardSkeleton';
import Swal from 'sweetalert2';

const Dashboard = () => {
    const [allTransactions, setAllTransactions] = useState([]);
    const [timeFilter, setTimeFilter] = useState('6M');
    const [hasAutoPickedFilter, setHasAutoPickedFilter] = useState(false);
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [isLoaded, setIsLoaded] = useState(false);
    const [balanceOffset, setBalanceOffset] = useState(0);
    const [budgetCap, setBudgetCap] = useState(3000);

    const transactions = React.useMemo(() => filterTransactionsByPeriod(allTransactions, timeFilter), [allTransactions, timeFilter]);
    const analytics = React.useMemo(() => calculateAnalytics(transactions), [transactions]);
    const allTimeBalance = React.useMemo(() => calculateAnalytics(allTransactions)?.totalNetWorth || 0, [allTransactions]);

    useEffect(() => {
        const expenseDataRef = ref(database, 'expense_data_history/');
        const unsubscribe = onValue(expenseDataRef, (snapshot) => {
            if (snapshot.exists()) {
                const data = snapshot.val();
                const expenseList = Object.keys(data).map(key => ({
                    id: key,
                    ...data[key]
                }));
                expenseList.forEach(tx => {
                    if (tx.purpose === 'Auto System Saved') {
                        remove(ref(database, 'expense_data_history/' + tx.id));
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

        const settingsRef = ref(database, 'dashboard_settings/');
        const unsubscribeSettings = onValue(settingsRef, (snapshot) => {
            if (snapshot.exists()) {
                const settings = snapshot.val();
                setBalanceOffset(typeof settings.balanceOffset === 'number' ? settings.balanceOffset : 0);
                setBudgetCap(typeof settings.monthlyBudgetCap === 'number' ? settings.monthlyBudgetCap : 3000);
            } else {
                setBalanceOffset(0);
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
        const newOffset = Number((numericTarget - allTimeBalance).toFixed(2));
        try {
            await update(ref(database, 'dashboard_settings'), { balanceOffset: newOffset });
            showToast('Total Balance Updated', `Balance set to ₹${numericTarget.toLocaleString('en-IN')}`);
        } catch (error) {
            console.error('Failed to update balance:', error);
            showToast('Error', 'Could not update total balance in Firebase', 'error');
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
                remove(ref(database, 'expense_data_history')),
                remove(ref(database, 'budget_allocations')),
                update(ref(database, 'dashboard_settings'), { balanceOffset: 0 })
            ]);
            showToast('Database Reset', 'All transactions removed and Total Balance reset to ₹0');
        } catch (error) {
            console.error('Failed to reset database:', error);
            showToast('Error', 'Could not reset data in Firebase', 'error');
        }
    };

    const handleSyncBalance = async () => {
        try {
            await update(ref(database, 'dashboard_settings'), { balanceOffset: 0 });
            showToast('Balance Synced', 'Total Balance restored to transaction history total');
        } catch (error) {
            console.error('Failed to sync balance:', error);
            showToast('Error', 'Could not sync balance in Firebase', 'error');
        }
    };

    const handleUpdateBudgetCap = async (newCap) => {
        const numericCap = Number(newCap);
        if (Number.isNaN(numericCap) || numericCap < 0) return;
        try {
            await update(ref(database, 'dashboard_settings'), { monthlyBudgetCap: numericCap });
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
            await update(ref(database, 'expense_data_history/' + tx.id), {
                category: trimmed,
                correction_history: nextHistory
            });
            showToast('Category Updated', `${tx.purpose || 'Transaction'} moved to ${trimmed}`);
        } catch (error) {
            console.error('Failed to recategorize transaction:', error);
            showToast('Error', 'Could not update category', 'error');
        }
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
        balanceOffset,
        budgetCap,
        onUpdateBalance: handleUpdateBalance,
        onResetBalance: handleResetBalance,
        onSyncBalance: handleSyncBalance,
        onUpdateBudgetCap: handleUpdateBudgetCap,
        onRecategorize: handleRecategorize
    };

    return (
        <>
            <div className="hidden md:flex w-full h-full">
                <DesktopView {...viewProps} />
            </div>
            <div className="flex md:hidden w-full h-full">
                <MobileView {...viewProps} />
            </div>
        </>
    );
};

export default Dashboard;