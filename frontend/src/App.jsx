import { useEffect, useMemo, useState } from 'react';

const API_URL = 'http://127.0.0.1:8000/api';

const initialPurchaseForm = {
  purchase_number: '',
  purchase_date: new Date().toISOString().slice(0, 10),
  material_name: '',
  original_quantity: '',
  purchase_price: '',
  notes: '',
};

const initialOrderForm = {
  order_number: '',
  order_name: '',
  customer_name: '',
  order_date: new Date().toISOString().slice(0, 10),
  amount_received: '',
};

const initialOrderItem = {
  purchase_id: '',
  material_name: '',
  quantity_used: '',
  purchase_price: '',
  unit_cost: '',
  material_cost: '',
  remaining_quantity_before_use: '',
  quantity_error: '',
};

const calculateItemCosts = (item) => {
  const purchasePrice = item.purchase_price === '' ? null : Number(item.purchase_price);
  const remainingQuantity = item.remaining_quantity_before_use === '' ? null : Number(item.remaining_quantity_before_use);
  const quantityUsed = item.quantity_used === '' ? null : Number(item.quantity_used);

  let unitCost = '';
  let materialCost = '';
  let quantityError = '';

  if (purchasePrice !== null && remainingQuantity !== null && remainingQuantity > 0) {
    unitCost = (purchasePrice / remainingQuantity).toFixed(2);
  }

  if (unitCost && quantityUsed !== null) {
    materialCost = (quantityUsed * Number(unitCost)).toFixed(2);
  }

  if (quantityUsed !== null && remainingQuantity !== null && quantityUsed > remainingQuantity) {
    const materialName = item.material_name || 'مادة غير محددة';
    quantityError = `Not enough stock for ${materialName}. Available: ${remainingQuantity} Requested: ${quantityUsed}`;
  }

  return { unitCost, materialCost, quantityError };
};

const updateMonthlySeries = (series, orderDate, value) => {
  const month = new Date(orderDate).toISOString().slice(0, 7);
  const nextSeries = [...series];
  const entryIndex = nextSeries.findIndex((entry) => entry.month === month);
  const numericValue = Number(value || 0);

  if (entryIndex >= 0) {
    nextSeries[entryIndex] = {
      ...nextSeries[entryIndex],
      value: Number(nextSeries[entryIndex].value || 0) + numericValue,
    };
  } else {
    nextSeries.push({ month, value: numericValue });
  }

  return nextSeries.sort((a, b) => a.month.localeCompare(b.month)).slice(-6);
};

function App() {
  const [dashboard, setDashboard] = useState(null);
  const [purchases, setPurchases] = useState([]);
  const [orders, setOrders] = useState([]);
  const [purchaseForm, setPurchaseForm] = useState(initialPurchaseForm);
  const [orderForm, setOrderForm] = useState(initialOrderForm);
  const [draftItems, setDraftItems] = useState([]);
  const [draftItem, setDraftItem] = useState(initialOrderItem);
  const [editingOrderId, setEditingOrderId] = useState(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [notice, setNotice] = useState('');

  const fetchData = async () => {
    try {
      const [dashboardRes, purchasesRes, ordersRes] = await Promise.all([
        fetch(`${API_URL}/dashboard`),
        fetch(`${API_URL}/purchases`),
        fetch(`${API_URL}/orders`),
      ]);

      if (!dashboardRes.ok || !purchasesRes.ok || !ordersRes.ok) {
        throw new Error('Failed to refresh dashboard data');
      }

      setDashboard(await dashboardRes.json());
      setPurchases(await purchasesRes.json());
      setOrders(await ordersRes.json());
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handlePurchaseSubmit = async (event) => {
    event.preventDefault();
    const response = await fetch(`${API_URL}/purchases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...purchaseForm,
        purchase_number: Number(purchaseForm.purchase_number),
        original_quantity: Number(purchaseForm.original_quantity),
        purchase_price: Number(purchaseForm.purchase_price),
        purchase_date: `${purchaseForm.purchase_date}T00:00:00`,
      }),
    });
    if (response.ok) {
      setNotice('تم حفظ دفعة الشراء بنجاح');
      setPurchaseForm(initialPurchaseForm);
      fetchData();
    }
  };

  const resetOrderEditor = () => {
    setOrderForm(initialOrderForm);
    setDraftItems([]);
    setDraftItem(initialOrderItem);
    setEditingOrderId(null);
  };

  const handleOrderDelete = async (orderId) => {
    const confirmed = window.confirm('Are you sure you want to delete this order?');
    if (!confirmed) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/orders/${orderId}`, { method: 'DELETE' });
      if (!response.ok) {
        throw new Error('Failed to delete order');
      }

      setOrders((currentOrders) => currentOrders.filter((order) => order.id !== orderId));
      setNotice('Order deleted successfully.');
      await fetchData();
    } catch (error) {
      console.error(error);
      setNotice('Failed to delete order.');
    }
  };

  const updateDraftItem = (field, value) => {
    const currentItem = { ...draftItem };
    currentItem[field] = value;

    if (field === 'purchase_id') {
      const selectedPurchase = purchases.find((purchase) => purchase.id === Number(value));
      if (selectedPurchase) {
        currentItem.material_name = selectedPurchase.material_name;
        currentItem.purchase_price = selectedPurchase.purchase_price;
        currentItem.remaining_quantity_before_use = selectedPurchase.remaining_quantity;
      }
    }

    const { unitCost, materialCost, quantityError } = calculateItemCosts(currentItem);
    currentItem.unit_cost = unitCost;
    currentItem.material_cost = materialCost;
    currentItem.quantity_error = quantityError;
    setDraftItem(currentItem);
  };

  const updateDraftMaterial = (index, field, value) => {
    const nextItems = [...draftItems];
    const currentItem = { ...nextItems[index] };
    currentItem[field] = value;

    if (field === 'purchase_id') {
      const selectedPurchase = purchases.find((purchase) => purchase.id === Number(value));
      if (selectedPurchase) {
        currentItem.material_name = selectedPurchase.material_name;
        currentItem.purchase_price = selectedPurchase.purchase_price;
        currentItem.remaining_quantity_before_use = selectedPurchase.remaining_quantity;
      }
    }

    const { unitCost, materialCost, quantityError } = calculateItemCosts(currentItem);
    currentItem.unit_cost = unitCost;
    currentItem.material_cost = materialCost;
    currentItem.quantity_error = quantityError;
    nextItems[index] = currentItem;
    setDraftItems(nextItems);
  };

  const removeDraftMaterial = (index) => {
    setDraftItems((currentItems) => currentItems.filter((_, itemIndex) => itemIndex !== index));
  };

  const addOrderMaterial = () => {
    const hasHeaderValues = orderForm.order_number && orderForm.order_name && orderForm.order_date && orderForm.amount_received;
    if (!hasHeaderValues) {
      setNotice('يرجى تعبئة بيانات الطلب الأساسية قبل إضافة مادة');
      return;
    }

    if (!draftItem.purchase_id || !draftItem.material_name || draftItem.quantity_used === '' || draftItem.purchase_price === '' || draftItem.remaining_quantity_before_use === '') {
      setNotice('يرجى إكمال جميع حقول المادة قبل إضافتها');
      return;
    }

    if (draftItem.quantity_error) {
      setNotice(draftItem.quantity_error);
      console.error('Draft material validation failed:', draftItem.quantity_error);
      return;
    }

    const { unitCost, materialCost, quantityError } = calculateItemCosts(draftItem);
    const itemToAdd = {
      ...draftItem,
      purchase_id: Number(draftItem.purchase_id),
      quantity_used: Number(draftItem.quantity_used),
      purchase_price: Number(draftItem.purchase_price),
      unit_cost: Number(unitCost || 0),
      material_cost: Number(materialCost || 0),
      remaining_quantity_before_use: Number(draftItem.remaining_quantity_before_use),
      quantity_error: quantityError || '',
    };

    setDraftItems((currentItems) => [...currentItems, itemToAdd]);
    setDraftItem(initialOrderItem);
    setNotice('');
  };

  const handleOrderSubmit = async (event) => {
    event.preventDefault();

    const hasHeaderValues = orderForm.order_number && orderForm.order_name && orderForm.order_date && orderForm.amount_received;
    if (!hasHeaderValues) {
      setNotice('يرجى تعبئة جميع حقول الطلب الأساسية');
      return;
    }

    if (draftItems.length === 0) {
      setNotice('يرجى إضافة مادة واحدة على الأقل قبل حفظ الطلب');
      return;
    }

    const invalidItem = draftItems.find((item) => item.quantity_error);
    if (invalidItem) {
      const errorMessage = invalidItem.quantity_error || 'Invalid material quantity';
      console.error('Order validation failed:', errorMessage);
      setNotice(errorMessage);
      return;
    }

    try {
      const payload = {
        order_number: Number(orderForm.order_number),
        order_name: orderForm.order_name,
        customer_name: orderForm.customer_name || null,
        order_date: `${orderForm.order_date}T00:00:00`,
        amount_received: Number(orderForm.amount_received),
        items: draftItems.map((item) => ({
          ...item,
          purchase_id: Number(item.purchase_id),
          quantity_used: Number(item.quantity_used || 0),
          purchase_price: Number(item.purchase_price || 0),
          unit_cost: Number(item.unit_cost || 0),
          material_cost: Number(item.material_cost || 0),
          remaining_quantity_before_use: Number(item.remaining_quantity_before_use || 0),
        })),
      };

      const response = await fetch(`${API_URL}/orders${editingOrderId ? `/${editingOrderId}` : ''}`, {
        method: editingOrderId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorPayload = await response.json().catch(() => ({ detail: 'Failed to save order.' }));
        const errorMessage = errorPayload.detail || 'Failed to save order.';
        console.error('Order save failed:', errorMessage);
        throw new Error(errorMessage);
      }

      const savedOrder = await response.json();
      const amountReceived = Number(savedOrder.amount_received || 0);
      const totalMaterialCost = Number(savedOrder.total_material_cost || 0);
      const profit = Number(savedOrder.profit || 0);

      setOrders((currentOrders) => {
        if (editingOrderId) {
          return currentOrders.map((order) => (order.id === editingOrderId ? savedOrder : order));
        }

        return [savedOrder, ...currentOrders];
      });
      setNotice(editingOrderId ? 'Order updated successfully.' : 'Order saved successfully.');
      resetOrderEditor();
      await fetchData();
    } catch (error) {
      console.error(error);
      setNotice(error.message || 'Failed to save order.');
    }
  };

  const handleExport = () => {
    window.open(`${API_URL}/export`, '_blank');
  };

  const totalMaterialCost = useMemo(() => {
    return draftItems.reduce((sum, item) => sum + Number(item.material_cost || 0), 0);
  }, [draftItems]);

  const profitPreview = useMemo(() => {
    return Number(orderForm.amount_received || 0) - totalMaterialCost;
  }, [orderForm.amount_received, totalMaterialCost]);

  return (
    <div className="min-h-screen bg-[#fffafc] text-slate-700" dir="rtl">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 rounded-[28px] border border-pink-100 bg-white p-6 shadow-[0_20px_60px_-25px_rgba(244,114,182,0.25)]">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.24em] text-pink-400">نظام إدارة التكاليف والربح</p>
              <h1 className="mt-2 text-3xl font-semibold text-slate-800">لوحة تحكم أنيقة لقياس التكاليف والربح</h1>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setActiveTab('orders')} className="rounded-full bg-pink-500 px-4 py-2 text-sm font-medium text-white shadow-sm">طلب جديد</button>
              <button onClick={() => setActiveTab('purchases')} className="rounded-full border border-pink-200 bg-pink-50 px-4 py-2 text-sm font-medium text-pink-600">شراء جديد</button>
              <button onClick={handleExport} className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700">تصدير Excel</button>
            </div>
          </div>
        </div>

        {notice ? <div className="mb-4 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</div> : null}

        <div className="mb-6 grid gap-4 md:grid-cols-4">
          {[
            { title: 'إجمالي الطلبات', value: dashboard?.total_orders ?? 0, tone: 'bg-white' },
            { title: 'إجمالي الإيرادات', value: `₪${(dashboard?.total_revenue ?? 0).toFixed(2)}`, tone: 'bg-pink-50' },
            { title: 'إجمالي تكلفة المواد', value: `₪${(dashboard?.total_material_cost ?? 0).toFixed(2)}`, tone: 'bg-rose-50' },
            { title: 'إجمالي الربح', value: `₪${(dashboard?.total_profit ?? 0).toFixed(2)}`, tone: 'bg-emerald-50' },
          ].map((card) => (
            <div key={card.title} className={`rounded-[24px] border border-pink-100 p-4 shadow-sm ${card.tone}`}>
              <p className="text-sm text-slate-500">{card.title}</p>
              <p className="mt-2 text-2xl font-semibold text-slate-800">{card.value}</p>
            </div>
          ))}
        </div>

        <div className="mb-6 grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-[28px] border border-pink-100 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-800">المبيعات الشهرية</h2>
              <span className="text-sm text-slate-400">إيرادات وربح وتكاليف</span>
            </div>
            <div className="space-y-3">
              {dashboard?.monthly_revenue?.slice(-6).map((item) => (
                <div key={item.month} className="rounded-2xl bg-slate-50 p-3">
                  <div className="flex items-center justify-between text-sm text-slate-600">
                    <span>{item.month}</span>
                    <span className="font-semibold text-pink-600">₪{item.value.toFixed(2)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[28px] border border-pink-100 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-800">الطلبات الأخيرة</h2>
              <span className="text-sm text-slate-400">أحدث السجلات</span>
            </div>
            <div className="space-y-3">
              {orders.slice(0, 4).map((order) => (
                <div key={order.id} className="rounded-2xl bg-pink-50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-800">{order.order_name}</span>
                    <span className="text-sm text-pink-600">₪{order.profit.toFixed(2)}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">{order.customer_name || 'بدون عميل'} • {new Date(order.order_date).toLocaleDateString('ar-EG')}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mb-6 flex gap-3 rounded-[24px] border border-pink-100 bg-white p-3 shadow-sm">
          {['dashboard', 'purchases', 'orders'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`rounded-full px-4 py-2 text-sm font-medium ${activeTab === tab ? 'bg-pink-500 text-white' : 'bg-slate-50 text-slate-600'}`}
            >
              {tab === 'dashboard' ? 'لوحة التحكم' : tab === 'purchases' ? 'دفعات الشراء' : 'الطلبات'}
            </button>
          ))}
        </div>

        {activeTab === 'purchases' ? (
          <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
            <div className="rounded-[28px] border border-pink-100 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-800">إضافة دفعة شراء</h2>
              <form onSubmit={handlePurchaseSubmit} className="mt-4 space-y-3">
                <input required value={purchaseForm.purchase_number} onChange={(e) => setPurchaseForm({ ...purchaseForm, purchase_number: e.target.value })} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" placeholder="رقم الشراء" />
                <input required type="date" value={purchaseForm.purchase_date} onChange={(e) => setPurchaseForm({ ...purchaseForm, purchase_date: e.target.value })} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" />
                <input required value={purchaseForm.material_name} onChange={(e) => setPurchaseForm({ ...purchaseForm, material_name: e.target.value })} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" placeholder="اسم المادة" />
                <input required type="number" step="0.01" value={purchaseForm.original_quantity} onChange={(e) => setPurchaseForm({ ...purchaseForm, original_quantity: e.target.value })} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" placeholder="الكمية الأصلية" />
                <input required type="number" step="0.01" value={purchaseForm.purchase_price} onChange={(e) => setPurchaseForm({ ...purchaseForm, purchase_price: e.target.value })} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" placeholder="سعر الشراء" />
                <textarea value={purchaseForm.notes} onChange={(e) => setPurchaseForm({ ...purchaseForm, notes: e.target.value })} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" placeholder="ملاحظات" rows="3" />
                <button type="submit" className="w-full rounded-full bg-pink-500 px-4 py-2 font-medium text-white">حفظ دفعة الشراء</button>
              </form>
            </div>

            <div className="rounded-[28px] border border-pink-100 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-800">سجل دفعات الشراء</h2>
              <div className="mt-4 space-y-3">
                {purchases.map((purchase) => (
                  <div key={purchase.id} className="rounded-2xl border border-pink-100 bg-slate-50 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">#{purchase.purchase_number} • {purchase.material_name}</span>
                      <span className="text-sm text-pink-600">₪{purchase.unit_cost.toFixed(2)} / وحدة</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">الكمية المتبقية: {purchase.remaining_quantity} • السعر: ₪{purchase.purchase_price}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {activeTab === 'orders' ? (
          <div className="rounded-[28px] border border-pink-100 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-800">إنشاء طلب جديد</h2>
            <form onSubmit={handleOrderSubmit} className="mt-4 space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <input required value={orderForm.order_number} onChange={(e) => setOrderForm({ ...orderForm, order_number: e.target.value })} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" placeholder="رقم الطلب" />
                <input required value={orderForm.order_name} onChange={(e) => setOrderForm({ ...orderForm, order_name: e.target.value })} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" placeholder="اسم الطلب" />
                <input value={orderForm.customer_name} onChange={(e) => setOrderForm({ ...orderForm, customer_name: e.target.value })} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" placeholder="اسم العميل" />
                <input required type="date" value={orderForm.order_date} onChange={(e) => setOrderForm({ ...orderForm, order_date: e.target.value })} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" />
                <input required type="number" step="0.01" value={orderForm.amount_received} onChange={(e) => setOrderForm({ ...orderForm, amount_received: e.target.value })} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" placeholder="المبلغ المستلم" />
              </div>

              <div className="rounded-2xl border border-pink-100 bg-pink-50 p-3">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-slate-800">التكلفة الإجمالية للمواد</p>
                  <p className="text-xl font-semibold text-pink-600">₪{totalMaterialCost.toFixed(2)}</p>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <p className="font-semibold text-slate-800">الربح المتوقع</p>
                  <p className="text-xl font-semibold text-emerald-600">₪{profitPreview.toFixed(2)}</p>
                </div>
              </div>

              {editingOrderId ? (
                <div className="flex gap-3">
                  <button type="button" onClick={resetOrderEditor} className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700">إلغاء</button>
                </div>
              ) : null}

              <div className="rounded-2xl border border-pink-100 bg-white p-3">
                <div className="grid gap-3 md:grid-cols-2">
                  <select required value={draftItem.purchase_id} onChange={(e) => updateDraftItem('purchase_id', e.target.value)} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2">
                    <option value="">اختر دفعة الشراء</option>
                    {purchases.map((purchase) => (<option key={purchase.id} value={purchase.id}>{purchase.material_name} • {purchase.remaining_quantity}</option>))}
                  </select>
                  <input value={draftItem.material_name} onChange={(e) => updateDraftItem('material_name', e.target.value)} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" placeholder="اسم المادة" />
                  <input type="number" step="0.01" min="0" value={draftItem.purchase_price} onChange={(e) => updateDraftItem('purchase_price', e.target.value)} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" placeholder="سعر الشراء" />
                  <input type="number" step="0.01" min="0" value={draftItem.remaining_quantity_before_use} onChange={(e) => updateDraftItem('remaining_quantity_before_use', e.target.value)} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" placeholder="الكمية المتبقية قبل الاستخدام" />
                  <input type="number" step="0.01" min="0" value={draftItem.quantity_used} onChange={(e) => updateDraftItem('quantity_used', e.target.value)} className="w-full rounded-2xl border border-pink-100 bg-pink-50 px-3 py-2" placeholder="الكمية المستخدمة" />
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <input type="text" value={draftItem.unit_cost} readOnly className="w-full rounded-2xl border border-pink-100 bg-slate-100 px-3 py-2 text-slate-600" placeholder="التكلفة للوحدة (تلقائي)" />
                  <input type="text" value={draftItem.material_cost} readOnly className="w-full rounded-2xl border border-pink-100 bg-slate-100 px-3 py-2 text-slate-600" placeholder="تكلفة المادة (تلقائي)" />
                </div>
                {draftItem.quantity_error ? <p className="mt-2 text-sm font-medium text-rose-600">{draftItem.quantity_error}</p> : null}
                <div className="mt-4 flex gap-3">
                  <button type="button" onClick={addOrderMaterial} className="rounded-full border border-pink-200 bg-pink-50 px-4 py-2 text-sm font-medium text-pink-600">+ إضافة مادة</button>
                </div>
              </div>

              {draftItems.length > 0 ? (
                <div className="overflow-x-auto rounded-2xl border border-pink-100 bg-slate-50 p-3">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b text-right text-slate-600">
                        <th className="px-2 py-2">المادة</th>
                        <th className="px-2 py-2">الكمية المستخدمة</th>
                        <th className="px-2 py-2">سعر الشراء</th>
                        <th className="px-2 py-2">التكلفة للوحدة</th>
                        <th className="px-2 py-2">تكلفة المادة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {draftItems.map((item, index) => (
                        <tr key={`${item.purchase_id}-${index}`} className={`border-b last:border-b-0 ${item.quantity_error ? 'bg-rose-50' : ''}`}>
                          <td className="px-2 py-2">
                            <select value={item.purchase_id} onChange={(e) => updateDraftMaterial(index, 'purchase_id', e.target.value)} className="w-full rounded-xl border border-pink-100 bg-white px-2 py-1">
                              <option value="">اختر دفعة الشراء</option>
                              {purchases.map((purchase) => (<option key={purchase.id} value={purchase.id}>{purchase.material_name}</option>))}
                            </select>
                          </td>
                          <td className="px-2 py-2">
                            <input type="number" step="0.01" min="0" value={item.quantity_used} onChange={(e) => updateDraftMaterial(index, 'quantity_used', e.target.value)} className="w-full rounded-xl border border-pink-100 bg-white px-2 py-1" />
                          </td>
                          <td className="px-2 py-2">
                            <input type="number" step="0.01" min="0" value={item.purchase_price} onChange={(e) => updateDraftMaterial(index, 'purchase_price', e.target.value)} className="w-full rounded-xl border border-pink-100 bg-white px-2 py-1" />
                          </td>
                          <td className="px-2 py-2">₪{Number(item.unit_cost || 0).toFixed(2)}</td>
                          <td className="px-2 py-2">₪{Number(item.material_cost || 0).toFixed(2)}</td>
                          <td className="px-2 py-2">
                            <button type="button" onClick={() => removeDraftMaterial(index)} className="text-sm text-rose-500">حذف</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-500">لم تتم إضافة أي مواد بعد.</p>
              )}

              <div className="flex gap-3">
                <button type="submit" className="rounded-full bg-pink-500 px-4 py-2 font-medium text-white">{editingOrderId ? 'حفظ التغييرات' : 'حفظ الطلب'}</button>
              </div>
            </form>
          </div>
        ) : null}

        <div className="mt-6 rounded-[28px] border border-pink-100 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-800">سجل الطلبات</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b bg-pink-50 text-right text-slate-600">
                  <th className="px-3 py-2">رقم الطلب</th>
                  <th className="px-3 py-2">اسم الطلب</th>
                  <th className="px-3 py-2">العميل</th>
                  <th className="px-3 py-2">التاريخ</th>
                  <th className="px-3 py-2">التكلفة</th>
                  <th className="px-3 py-2">الدخل</th>
                  <th className="px-3 py-2">الربح</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id} className="border-b last:border-b-0">
                    <td className="px-3 py-2">#{order.order_number}</td>
                    <td className="px-3 py-2">{order.order_name}</td>
                    <td className="px-3 py-2">{order.customer_name || '—'}</td>
                    <td className="px-3 py-2">{new Date(order.order_date).toLocaleDateString('ar-EG')}</td>
                    <td className="px-3 py-2">₪{order.total_material_cost.toFixed(2)}</td>
                    <td className="px-3 py-2">₪{order.amount_received.toFixed(2)}</td>
                    <td className="px-3 py-2">₪{order.profit.toFixed(2)}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button type="button" onClick={() => startEditingOrder(order)} className="rounded-full border border-pink-200 bg-pink-50 px-3 py-1 text-sm font-medium text-pink-600">
                          ✏️ Edit
                        </button>
                        <button type="button" onClick={() => handleOrderDelete(order.id)} className="rounded-full bg-rose-500 px-3 py-1 text-sm font-medium text-white">
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
