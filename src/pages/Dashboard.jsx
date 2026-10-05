import React, { useState, useEffect } from 'react';
import { ref, onValue, remove } from "firebase/database";
import { database } from '../services/firebase';
import { calculateAnalytics, parseTxDate, filterTransactionsByPeriod } from '../utils/analytics';
import DesktopView from '../components/Dashboard/DesktopView';
import MobileView from '../components/Dashboard/MobileView';

const Dashboard = () => {
    const [allTransactions, setAllTransactions] = useState([]);
    const [timeFilter, setTimeFilter] = useState('6M');
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [isLoaded, setIsLoaded] = useState(false);

    const transactions = React.useMemo(() => filterTransactionsByPeriod(allTransactions, timeFilter), [allTransactions, timeFilter]);
    const analytics = React.useMemo(() => calculateAnalytics(transactions), [transactions]);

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


            } else {
                setAllTransactions([]);
                setIsLoaded(true);
            }
        });

        return () => unsubscribe();
    }, []);

    if (!isLoaded) {
        return (
            <div className="flex items-center justify-center h-full w-full py-20">
                <span className="material-symbols-outlined animate-spin text-4xl text-secondary">autorenew</span>
            </div>
        );
    }

    return (
        <>
            <div className="hidden md:flex w-full h-full">
                <DesktopView allTransactions={allTransactions} transactions={transactions} analytics={analytics} timeFilter={timeFilter} setTimeFilter={setTimeFilter} selectedDate={selectedDate} setSelectedDate={setSelectedDate} />
            </div>
            <div className="flex md:hidden w-full h-full">
                <MobileView allTransactions={allTransactions} transactions={transactions} analytics={analytics} timeFilter={timeFilter} setTimeFilter={setTimeFilter} selectedDate={selectedDate} setSelectedDate={setSelectedDate} />
            </div>
        </>
    );
};

export default Dashboard;