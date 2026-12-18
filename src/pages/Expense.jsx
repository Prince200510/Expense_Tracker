import { Routes, Route, Navigate } from 'react-router-dom';
import Dashboard from './Dashboard';
import Transactions from './Transactions';
import Download_Transaction from './Download_Transaction';
import Save_note from './Save_note';
import DashboardLayout from '../layouts/DashboardLayout';
import { BankFilterProvider } from '../contexts/BankFilterContext';

import Budgets from './Budgets';
import Reports from './Reports';
import SavingsFD from './SavingsFD';
import TripsPlans from './TripsPlans';
import BillCalculator from './BillCalculator';
import Settings from './Settings';

const Expense = ({ setIsAuthenticated }) => {
    return (
        <BankFilterProvider>
            <DashboardLayout setIsAuthenticated={setIsAuthenticated}>
                <Routes>
                    <Route path="/" element={<Navigate to="main" />} />
                    <Route path="main" element={<Dashboard />} />
                    <Route path="transactions" element={<Transactions />} />
                    <Route path="budgets" element={<Budgets />} />
                    <Route path="reports" element={<Reports />} />
                    <Route path="savings" element={<SavingsFD />} />
                    <Route path="trips" element={<TripsPlans />} />
                    <Route path="bill-calculator" element={<BillCalculator />} />
                    <Route path="download" element={<Download_Transaction />} />
                    <Route path="savenote" element={<Save_note />} />
                    <Route path="settings" element={<Settings />} />
                </Routes>
            </DashboardLayout>
        </BankFilterProvider>
    );
};

export default Expense;
