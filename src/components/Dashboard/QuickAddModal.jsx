import React, { useState, useEffect } from 'react';
import { ref, push, update } from "firebase/database";
import { database } from '../../services/firebase';
import Swal from 'sweetalert2';

const QuickAddModal = ({ isOpen, onClose, editTx }) => {
    const [amount, setAmount] = useState('');
    const [purpose, setPurpose] = useState('');
    const [type, setType] = useState('debit'); 
    const [category, setCategory] = useState('');
    const [description, setDescription] = useState('');
    const [paymentMethod, setPaymentMethod] = useState('GPay');
    
    useEffect(() => {
        if (editTx && isOpen) {
            setAmount(editTx.amount || '');
            setPurpose(editTx.purpose || '');
            setType(editTx.type || 'debit');
            setCategory(editTx.category || '');
            setDescription(editTx.description || '');
            setPaymentMethod(editTx.payment_method || 'GPay');
        } else if (isOpen) {
            setAmount('');
            setPurpose('');
            setType('debit');
            setCategory('');
            setDescription('');
            setPaymentMethod('GPay');
        }
    }, [editTx, isOpen]);

    if (!isOpen) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        
        if (!amount || !purpose) return;

        const dateObj = new Date();
        const dateStr = dateObj.toLocaleDateString('en-GB'); // dd/mm/yyyy
        const timeStr = dateObj.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});

        const newTx = {
            amount: amount,
            purpose: purpose,
            type: type,
            date: editTx ? editTx.date : dateStr,
            time: editTx ? editTx.time : timeStr,
            category: category || 'General',
            payment_method: paymentMethod,
            description: description
        };

        try {
            if (editTx) {
                const txRef = ref(database, 'expense_data_history/' + editTx.id);
                await update(txRef, newTx);
            } else {
                const expenseRef = ref(database, 'expense_data_history');
                await push(expenseRef, newTx);
            }
            
            // Reset and close
            setAmount('');
            setPurpose('');
            setType('debit');
            setCategory('');
            setDescription('');
            setPaymentMethod('GPay');
            onClose();

            // Show Toast Notification
            Swal.fire({
                title: editTx ? 'Transaction Updated!' : 'Transaction Added!',
                text: `${type === 'credit' ? '+' : '-'}₹${amount} for ${purpose}`,
                icon: 'success',
                toast: true,
                position: 'top-end',
                showConfirmButton: false,
                timer: 3000,
                timerProgressBar: true,
                customClass: {
                    popup: 'rounded-xl shadow-lg border border-gray-100',
                }
            });
        } catch (error) {
            console.error("Error adding transaction: ", error);
            Swal.fire({
                title: 'Error',
                text: 'Failed to save transaction',
                icon: 'error',
                toast: true,
                position: 'top-end',
                showConfirmButton: false,
                timer: 3000
            });
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-md p-4 animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-lg rounded-[24px] shadow-2xl flex flex-col overflow-hidden border border-white/20 animate-in zoom-in-95 duration-200">
                
                {/* Header with subtle gradient */}
                <div className="relative px-6 py-5 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-indigo-100 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center shadow-sm ${editTx ? 'bg-indigo-100 text-indigo-600' : 'bg-blue-100 text-blue-600'}`}>
                            <span className="material-symbols-outlined text-[20px]">{editTx ? 'edit' : 'add'}</span>
                        </div>
                        <div>
                            <h2 className="text-gray-900 text-[19px] font-bold tracking-tight">
                                {editTx ? 'Edit Transaction' : 'Quick Add'}
                            </h2>
                            <p className="text-gray-500 text-[13px] font-medium mt-0.5">Track your spending effortlessly</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="w-8 h-8 rounded-full bg-white/50 hover:bg-white text-gray-500 hover:text-gray-900 flex items-center justify-center transition-all shadow-sm">
                        <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-6">
                    {/* Amount & Type - The focal point */}
                    <div className="flex flex-col gap-4">
                        <div className="flex bg-gray-100/80 rounded-xl p-1.5 w-full gap-1.5">
                            <button 
                                type="button" 
                                onClick={() => setType('debit')}
                                className={`flex-1 py-2.5 text-[14px] font-semibold rounded-lg transition-all flex items-center justify-center gap-2 ${type === 'debit' ? 'bg-white text-red-600 shadow-sm border border-gray-200/50' : 'text-gray-500 hover:text-gray-700'}`}
                            >
                                <span className="material-symbols-outlined text-[18px]">arrow_downward</span>
                                Expense
                            </button>
                            <button 
                                type="button" 
                                onClick={() => setType('credit')}
                                className={`flex-1 py-2.5 text-[14px] font-semibold rounded-lg transition-all flex items-center justify-center gap-2 ${type === 'credit' ? 'bg-white text-emerald-600 shadow-sm border border-gray-200/50' : 'text-gray-500 hover:text-gray-700'}`}
                            >
                                <span className="material-symbols-outlined text-[18px]">arrow_upward</span>
                                Income
                            </button>
                        </div>

                        <div className="relative flex items-center justify-center">
                            <span className={`absolute left-0 text-3xl font-light ${type === 'debit' ? 'text-red-500' : 'text-emerald-500'}`}>₹</span>
                            <input 
                                type="number" 
                                required
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                                className={`w-full bg-transparent border-b-2 text-center text-5xl font-bold tracking-tight focus:outline-none transition-colors pb-2 ${type === 'debit' ? 'text-gray-900 border-gray-200 focus:border-red-500' : 'text-gray-900 border-gray-200 focus:border-emerald-500'}`}
                                placeholder="0"
                                autoFocus
                            />
                        </div>
                    </div>

                    <div className="w-full h-[1px] bg-gray-100"></div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1.5 col-span-2">
                            <label className="text-[12px] uppercase tracking-wider font-bold text-gray-500 ml-1">Title / Merchant</label>
                            <div className="relative">
                                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 material-symbols-outlined text-[18px] text-gray-400">storefront</span>
                                <input 
                                    type="text" 
                                    required
                                    value={purpose}
                                    onChange={(e) => setPurpose(e.target.value)}
                                    className="w-full h-12 pl-10 pr-4 bg-gray-50/50 rounded-xl border border-gray-200 text-gray-900 text-[14px] font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all placeholder:text-gray-400 placeholder:font-normal"
                                    placeholder="e.g. Amazon, Uber, Salary"
                                />
                            </div>
                        </div>
                        
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[12px] uppercase tracking-wider font-bold text-gray-500 ml-1">Category</label>
                            <div className="relative">
                                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 material-symbols-outlined text-[18px] text-gray-400">category</span>
                                <select 
                                    value={category}
                                    onChange={(e) => setCategory(e.target.value)}
                                    className="w-full h-12 pl-10 pr-8 bg-gray-50/50 rounded-xl border border-gray-200 text-gray-900 text-[14px] font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all appearance-none"
                                >
                                    <option value="">General</option>
                                    <option value="Food">Food & Dining</option>
                                    <option value="Housing">Housing</option>
                                    <option value="Transport">Transportation</option>
                                    <option value="Entertainment">Entertainment</option>
                                    <option value="Salary">Salary / Income</option>
                                </select>
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-[18px] text-gray-400 pointer-events-none">expand_more</span>
                            </div>
                        </div>
                        
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[12px] uppercase tracking-wider font-bold text-gray-500 ml-1">Payment Method</label>
                            <div className="relative">
                                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 material-symbols-outlined text-[18px] text-gray-400">payments</span>
                                <select 
                                    value={paymentMethod}
                                    onChange={(e) => setPaymentMethod(e.target.value)}
                                    className="w-full h-12 pl-10 pr-8 bg-gray-50/50 rounded-xl border border-gray-200 text-gray-900 text-[14px] font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all appearance-none"
                                >
                                    <option value="GPay">GPay</option>
                                    <option value="PhonePe">PhonePe</option>
                                    <option value="Cash">Cash</option>
                                    <option value="Credit Card">Credit Card</option>
                                    <option value="Debit Card">Debit Card</option>
                                    <option value="Bank Transfer">Bank Transfer</option>
                                </select>
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-[18px] text-gray-400 pointer-events-none">expand_more</span>
                            </div>
                        </div>

                        <div className="flex flex-col gap-1.5 col-span-2">
                            <div className="relative">
                                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 material-symbols-outlined text-[18px] text-gray-400">description</span>
                                <input 
                                    type="text" 
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    className="w-full h-12 pl-10 pr-4 bg-gray-50/50 rounded-xl border border-gray-200 text-gray-900 text-[14px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all placeholder:text-gray-400"
                                    placeholder="Add a quick note... (Optional)"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex justify-end gap-3 mt-2">
                        <button type="button" onClick={onClose} className="px-5 h-12 rounded-xl text-[14px] font-bold text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors">
                            Cancel
                        </button>
                        <button type="submit" className={`px-6 h-12 rounded-xl text-white text-[14px] font-bold shadow-lg shadow-indigo-200 hover:shadow-indigo-300 transition-all active:scale-95 flex items-center gap-2 ${type === 'debit' ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
                            {editTx ? 'Update Transaction' : 'Save Transaction'}
                            <span className="material-symbols-outlined text-[18px]">check_circle</span>
                        </button>
                    </div>
                </form>

            </div>
        </div>
    );
};

export default QuickAddModal;
