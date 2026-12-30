import React, { useEffect, useMemo, useState } from 'react';
import {
  PackagePlus,
  ArrowLeftRight,
  CheckCircle2,
  Package,
  QrCode,
  Printer,
  AlertTriangle,
  Boxes,
  FileText,
  Edit3,
  Trash2,
  Plus,
  RefreshCw,
  Download,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { BarcodeLabelCard } from '../components/BarcodeCanvas';
import { BarcodeScannerPanel } from '../components/BarcodeScannerPanel';
import { StockAllocationPanel } from '../components/StockAllocationPanel';
import { api, downloadFile, formatINR, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export type WarehouseTab =
  | 'dashboard'
  | 'products'
  | 'inventory'
  | 'allocation'
  | 'barcodes'
  | 'damaged'
  | 'reports';

export function WarehousePage({ initialTab = 'dashboard' }: { initialTab?: WarehouseTab }) {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<WarehouseTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const [devices, setDevices] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [skus, setSkus] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);

  // Inventory & Product filters
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [stateFilter, setStateFilter] = useState('ALL');
  const [skuFilter, setSkuFilter] = useState('ALL');
  const [productSearch, setProductSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [invScanning, setInvScanning] = useState(false);
  const [invScanFeedback, setInvScanFeedback] = useState<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null);
  const [identifiedDevice, setIdentifiedDevice] = useState<any | null>(null);

  // Product Form (Phase 3)
  const [editingSku, setEditingSku] = useState<any | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [statusTarget, setStatusTarget] = useState<any | null>(null);
  const [statusForm, setStatusForm] = useState({ status: 'AVAILABLE', reason: '' });
  const [statusSaving, setStatusSaving] = useState(false);
  const [skuForm, setSkuForm] = useState({
    variant_code: '',
    brand: 'Vivo',
    model: '',
    category: 'Smartphone',
    ram: '8GB',
    storage: '128GB',
    colour: '',
    description: '',
    low_stock_threshold: '3',
    cost_price: '',
    retail_price: '',
    dealer_price: '',
    initial_stock_qty: '0',
    identification_method: 'AUTO_INTERNAL_ID' as 'MANUAL_IMEI' | 'AUTO_INTERNAL_ID',
    imeisText: '',
    available_units: '',
  });

  // Add Stock Modal state
  const [addStockSku, setAddStockSku] = useState<any | null>(null);
  const [addStockQty, setAddStockQty] = useState('10');
  const [addStockMethod, setAddStockMethod] = useState<'MANUAL_IMEI' | 'AUTO_INTERNAL_ID'>('AUTO_INTERNAL_ID');
  const [addStockImeisText, setAddStockImeisText] = useState('');
  const [addingStock, setAddingStock] = useState(false);

  // Right-column: Register Physical Stock state
  const [stockSkuId, setStockSkuId] = useState('');
  const [stockSkuSearch, setStockSkuSearch] = useState('');
  const [stockAutocompleteOpen, setStockAutocompleteOpen] = useState(false);
  const [stockQty, setStockQty] = useState('1');
  const [stockRows, setStockRows] = useState<Array<{ imei1: string; barcode: string }>>([{ imei1: '', barcode: '' }]);
  const [registeringDevices, setRegisteringDevices] = useState(false);
  const [lastRegisteredBatch, setLastRegisteredBatch] = useState<{
    skuLabel: string;
    devices: Array<{ device_id: string; serial_number?: string; barcode?: string; imeis?: Array<{ imei: string }> }>;
  } | null>(null);
  const [lastCreatedSkuIds, setLastCreatedSkuIds] = useState<{ label: string; ids: string[] } | null>(null);

  // Barcodes & Manual Barcode Generator
  const [selectedBarcodeIds, setSelectedBarcodeIds] = useState<string[]>([]);
  const [manualBarcodes, setManualBarcodes] = useState<Record<string, string>>({});
  const [genForm, setGenForm] = useState({ sku_id: '', branch_id: '', imei: '', imei2: '', serial_number: '' });
  const [generatedDevice, setGeneratedDevice] = useState<any>(null);
  const [generatingBarcode, setGeneratingBarcode] = useState(false);

  const loadAll = async () => {
    try {
      const [d, b, s, mov] = await Promise.all([
        api.get('/devices'),
        api.get('/branches'),
        api.get('/skus'),
        api.get('/stock-movements'),
      ]);
      setDevices(d.data);
      setBranches(b.data);
      setSkus(s.data);
      setMovements(mov.data);
      const phoneSku = s.data.find((x: any) => !x.is_accessory) || s.data[0];
      if (b.data[0] && !genForm.branch_id) {
        setGenForm((f) => ({ ...f, branch_id: b.data[0].branch_id }));
      }
      if (phoneSku && !genForm.sku_id) {
        setGenForm((f) => ({ ...f, sku_id: phoneSku.sku_id }));
      }
      const firstActive = s.data.find((x: any) => x.is_active) || s.data[0];
      if (firstActive && !stockSkuId) {
        setStockSkuId(firstActive.sku_id);
        setStockSkuSearch(`${firstActive.brand} ${firstActive.model} (${firstActive.variant_code})`);
      }
    } catch (e) {
      showToast(getApiError(e), 'error');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Stats
  const stats = useMemo(() => {
    const total = devices.length;
    const available = devices.filter((d) => d.state === 'AVAILABLE').length;
    const reserved = devices.filter((d) => d.state === 'RESERVED').length;
    const inTransit = devices.filter((d) => d.state === 'IN_TRANSIT').length;
    const sold = devices.filter((d) => d.state === 'SOLD').length;
    const damaged = devices.filter((d) => d.state === 'ON_HOLD').length;
    return { total, available, reserved, inTransit, sold, damaged };
  }, [devices]);

  const lowStockSkus = useMemo(() => {
    return skus
      .filter((s) => !s.is_accessory)
      .filter((s) => (s._count?.devices ?? 0) <= (s.low_stock_threshold ?? 3));
  }, [skus]);

  const filteredDevices = useMemo(() => {
    return devices.filter((d) => {
      if (branchFilter !== 'ALL' && d.branch_id !== branchFilter) return false;
      if (stateFilter !== 'ALL' && d.state !== stateFilter) return false;
      if (skuFilter !== 'ALL' && d.sku_id !== skuFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        d.barcode?.toLowerCase().includes(q) ||
        d.serial_number?.toLowerCase().includes(q) ||
        d.sku?.model?.toLowerCase().includes(q) ||
        d.sku?.variant_code?.toLowerCase().includes(q) ||
        d.imeis?.some((i: any) => i.imei.toLowerCase().includes(q))
      );
    });
  }, [devices, branchFilter, stateFilter, skuFilter, search]);

  const filteredSkus = useMemo(() => {
    return skus.filter((s) => {
      if (categoryFilter !== 'ALL' && (s.category || 'Smartphone') !== categoryFilter) return false;
      if (!productSearch.trim()) return true;
      const q = productSearch.toLowerCase();
      return (
        s.model.toLowerCase().includes(q) ||
        s.variant_code.toLowerCase().includes(q) ||
        s.colour.toLowerCase().includes(q)
      );
    });
  }, [skus, categoryFilter, productSearch]);

  const damagedDevices = useMemo(() => devices.filter((d) => d.state === 'ON_HOLD'), [devices]);

  const existingImeisSet = useMemo(() => {
    const set = new Set<string>();
    for (const d of devices) {
      for (const im of d.imeis || []) {
        if (im.imei) set.add(String(im.imei).trim());
      }
    }
    return set;
  }, [devices]);

  const existingBarcodesSet = useMemo(() => {
    const set = new Set<string>();
    for (const d of devices) {
      if (d.barcode) set.add(String(d.barcode).trim());
    }
    return set;
  }, [devices]);

  const selectedStockSku = useMemo(
    () => skus.find((s) => s.sku_id === stockSkuId) || null,
    [skus, stockSkuId]
  );

  const autocompleteSkus = useMemo(() => {
    const active = skus.filter((s) => s.is_active);
    const q = stockSkuSearch.trim().toLowerCase();
    if (!q) return active.slice(0, 12);
    return active
      .filter(
        (s) =>
          s.model.toLowerCase().includes(q) ||
          s.variant_code.toLowerCase().includes(q) ||
          s.brand.toLowerCase().includes(q) ||
          (s.colour || '').toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [skus, stockSkuSearch]);

  const nextInternalIdStart = useMemo(() => {
    const brand = selectedStockSku?.brand || 'VIVO';
    const rawBrand = brand.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const prefix = `${rawBrand.slice(0, 8) || 'VIVO'}-`;
    let maxSeq = 0;
    for (const d of devices) {
      if (!d.serial_number || !d.serial_number.startsWith(prefix)) continue;
      const suffix = d.serial_number.slice(prefix.length);
      if (/^\d+$/.test(suffix)) {
        const n = Number.parseInt(suffix, 10);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    }
    return { prefix, nextNum: maxSeq + 1 };
  }, [devices, selectedStockSku]);

  const generateUniqueLuhnImei = (taken: Set<string>): string => {
    for (let attempt = 0; attempt < 50; attempt++) {
      const tac = '86' + String(Math.floor(100000 + Math.random() * 900000));
      const serial = String(Math.floor(100000 + Math.random() * 900000));
      const body = tac + serial; // 14 digits
      let sum = 0;
      for (let i = 0; i < 14; i++) {
        let d = Number(body[i]);
        if (i % 2 === 1) {
          d *= 2;
          if (d > 9) d -= 9;
        }
        sum += d;
      }
      const checkDigit = (10 - (sum % 10)) % 10;
      const candidate = body + String(checkDigit);
      if (!taken.has(candidate)) {
        taken.add(candidate);
        return candidate;
      }
    }
    return '';
  };

  const handleAutoFillRowImei = (idx: number) => {
    const taken = new Set<string>(existingImeisSet);
    stockRows.forEach((r, i) => {
      if (i !== idx && r.imei1.trim()) taken.add(r.imei1.trim());
    });
    const generated = generateUniqueLuhnImei(taken);
    if (!generated) {
      showToast('Could not generate a unique IMEI. Try again.', 'error');
      return;
    }
    setStockRows((prev) => prev.map((r, i) => (i === idx ? { ...r, imei1: generated } : r)));
  };

  const handleAutoFillAllImeis = () => {
    const taken = new Set<string>(existingImeisSet);
    stockRows.forEach((r) => {
      if (r.imei1.trim()) taken.add(r.imei1.trim());
    });
    setStockRows((prev) =>
      prev.map((r) => (r.imei1.trim() ? r : { ...r, imei1: generateUniqueLuhnImei(taken) }))
    );
  };

  const productCategories = useMemo(() => {
    const defaults = ['Smartphone', '5G Flagship', 'Budget Series', 'Charger', 'Earphones', 'Accessories'];
    const dynamic = skus.map((s) => s.category || 'Smartphone').filter(Boolean);
    return Array.from(new Set([...defaults, ...dynamic]));
  }, [skus]);

  // Product Handlers
  const handleSaveSku = async (e: React.FormEvent) => {
    e.preventDefault();
    const variantCode = skuForm.variant_code.trim().toUpperCase();
    const brand = skuForm.brand.trim();
    const model = skuForm.model.trim();
    const category = skuForm.category.trim();
    const isAccessoryCategory = category.toLowerCase().includes('accessor');
    const ram = skuForm.ram.trim() || (isAccessoryCategory ? '-' : '');
    const storage = skuForm.storage.trim() || (isAccessoryCategory ? '-' : '');
    const colour = skuForm.colour.trim() || (isAccessoryCategory ? '-' : '');
    const costPrice = Number(skuForm.cost_price);
    const retailPrice = skuForm.retail_price.trim() ? Number(skuForm.retail_price) : undefined;
    const dealerPrice = skuForm.dealer_price.trim() ? Number(skuForm.dealer_price) : undefined;
    const initialStockQty = skuForm.initial_stock_qty.trim() ? Number(skuForm.initial_stock_qty) : 0;

    if (!variantCode || variantCode.length < 2) {
      showToast('Model number / variant code must be at least 2 characters.', 'error');
      return;
    }
    if (!brand || !category || !model || (!isAccessoryCategory && (!ram || !storage || !colour))) {
      showToast('Please fill in all mandatory product fields.', 'error');
      return;
    }
    if (!Number.isFinite(costPrice) || costPrice <= 0) {
      showToast('Purchase price must be greater than 0.', 'error');
      return;
    }
    if (retailPrice !== undefined && (!Number.isFinite(retailPrice) || retailPrice <= 0)) {
      showToast('Retail price must be greater than 0.', 'error');
      return;
    }
    if (dealerPrice !== undefined && (!Number.isFinite(dealerPrice) || dealerPrice <= 0)) {
      showToast('Wholesale price must be greater than 0.', 'error');
      return;
    }
    if (!editingSku && (!Number.isInteger(initialStockQty) || initialStockQty < 0 || initialStockQty > 1000)) {
      showToast('Total stock quantity must be a whole number between 0 and 1000.', 'error');
      return;
    }
    const parsedImeis = skuForm.imeisText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!editingSku && initialStockQty > 0 && skuForm.identification_method === 'MANUAL_IMEI' && parsedImeis.length !== initialStockQty) {
      showToast(`Enter exactly ${initialStockQty} IMEI(s) for Manual IMEI Entry (currently ${parsedImeis.length}).`, 'error');
      return;
    }

    const dup = skus.find(
      (s) => s.variant_code.toUpperCase() === variantCode && s.sku_id !== editingSku?.sku_id
    );
    if (dup) {
      showToast(`Variant code "${variantCode}" already exists for ${dup.brand} ${dup.model}.`, 'error');
      return;
    }

    try {
      const payload = {
        variant_code: variantCode,
        brand,
        model,
        category,
        ram,
        storage,
        colour,
        description: skuForm.description.trim() || null,
        low_stock_threshold: Number(skuForm.low_stock_threshold || 3),
        cost_price: costPrice,
        retail_price: retailPrice,
        dealer_price: dealerPrice,
        ...(!editingSku
          ? {
              initial_stock_qty: initialStockQty,
              identification_method: skuForm.identification_method,
              ...(skuForm.identification_method === 'MANUAL_IMEI' && initialStockQty > 0 ? { imeis: parsedImeis } : {}),
            }
          : {}),
        ...(editingSku && skuForm.available_units !== '' ? { available_units: Number(skuForm.available_units) } : {}),
      };
      if (editingSku) {
        await api.patch(`/skus/${editingSku.sku_id}`, payload);
        showToast('Product model updated.', 'success');
      } else {
        const createdRes = await api.post('/skus', payload);
        const genIds: string[] = createdRes.data?.generated_internal_ids || [];
        if (genIds.length > 0) {
          setLastCreatedSkuIds({ label: `${brand} ${model} (${variantCode})`, ids: genIds });
        }
        showToast(
          initialStockQty > 0
            ? skuForm.identification_method === 'MANUAL_IMEI'
              ? `Product registered and ${initialStockQty} unit(s) added with manual IMEIs!`
              : `Product registered and ${initialStockQty} unit(s) added with auto-generated Internal IDs!`
            : 'Product model registered.',
          'success'
        );
      }
      setEditingSku(null);
      setSkuForm({
        variant_code: '',
        brand: 'Vivo',
        model: '',
        category: 'Smartphone',
        ram: '8GB',
        storage: '128GB',
        colour: '',
        description: '',
        low_stock_threshold: '3',
        cost_price: '',
        retail_price: '',
        dealer_price: '',
        initial_stock_qty: '0',
        identification_method: 'AUTO_INTERNAL_ID',
        imeisText: '',
        available_units: '',
      });
      await loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const handleRegisterPhysicalStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockSkuId) {
      showToast('Select a product model first.', 'error');
      return;
    }
    const targetSku = skus.find((s) => s.sku_id === stockSkuId);
    const imeisSeen = new Set<string>();
    const barcodesSeen = new Set<string>();
    for (let i = 0; i < stockRows.length; i++) {
      const im = stockRows[i].imei1.trim();
      const bc = stockRows[i].barcode.trim();
      if (im) {
        if (!/^\d{8,20}$/.test(im)) {
          showToast(`Row #${i + 1}: Invalid IMEI "${im}". Must be 8–20 digits.`, 'error');
          return;
        }
        if (imeisSeen.has(im)) {
          showToast(`Duplicate IMEI in list: ${im}`, 'error');
          return;
        }
        if (existingImeisSet.has(im)) {
          showToast(`IMEI already registered in system: ${im}`, 'error');
          return;
        }
        imeisSeen.add(im);
      }
      if (bc) {
        if (barcodesSeen.has(bc)) {
          showToast(`Duplicate barcode in list: ${bc}`, 'error');
          return;
        }
        if (existingBarcodesSet.has(bc)) {
          showToast(`Barcode already registered in system: ${bc}`, 'error');
          return;
        }
        barcodesSeen.add(bc);
      }
    }

    setRegisteringDevices(true);
    try {
      const res = await api.post(`/skus/${stockSkuId}/register-devices`, {
        mode: 'MANUAL',
        qty: stockRows.length,
        devices: stockRows.map((r) => ({
          imei1: r.imei1.trim() || '',
          barcode: r.barcode.trim() || '',
        })),
      });
      setLastRegisteredBatch({
        skuLabel: `${targetSku?.brand || ''} ${targetSku?.model || ''} (${targetSku?.variant_code || ''})`.trim(),
        devices: res.data.devices || [],
      });
      showToast(
        `Registered ${res.data.created_count} device(s) for ${targetSku?.brand || ''} ${targetSku?.model || ''} with unique Internal IDs!`,
        'success'
      );
      setStockQty('1');
      setStockRows([{ imei1: '', barcode: '' }]);
      await loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setRegisteringDevices(false);
    }
  };

  const handleAddWarehouseStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addStockSku) return;
    const qty = Number(addStockQty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 1000) {
      showToast('Enter a valid quantity between 1 and 1000.', 'error');
      return;
    }
    const parsedImeis = addStockImeisText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (addStockMethod === 'MANUAL_IMEI' && parsedImeis.length !== qty) {
      showToast(`Enter exactly ${qty} IMEI(s) for Manual IMEI Entry (currently ${parsedImeis.length}).`, 'error');
      return;
    }
    setAddingStock(true);
    try {
      await api.post(`/skus/${addStockSku.sku_id}/add-stock`, {
        qty,
        identification_method: addStockMethod,
        ...(addStockMethod === 'MANUAL_IMEI' ? { imeis: parsedImeis } : {}),
      });
      showToast(
        addStockMethod === 'MANUAL_IMEI'
          ? `Added ${qty} unit(s) to ${addStockSku.brand} ${addStockSku.model} with manual IMEIs!`
          : `Added ${qty} unit(s) to ${addStockSku.brand} ${addStockSku.model} with auto-generated Internal IDs!`,
        'success'
      );
      setAddStockSku(null);
      setAddStockQty('10');
      setAddStockImeisText('');
      await loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setAddingStock(false);
    }
  };

  const toggleHold = async (dev: any) => {
    try {
      const newState = dev.state === 'ON_HOLD' ? 'AVAILABLE' : 'ON_HOLD';
      await api.patch(`/devices/${dev.device_id}/state`, {
        state: newState,
        reason: newState === 'ON_HOLD' ? 'Placed on hold during inspection' : 'Cleared QC inspection',
      });
      showToast(`Device updated to ${newState}.`, 'success');
      loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  // Barcode handlers
  const handleManualGenerateBarcode = async (e: React.FormEvent, regenerate = false) => {
    e.preventDefault();
    setGeneratingBarcode(true);
    try {
      const reason = regenerate ? window.prompt('Enter reason for authorized barcode regeneration:') || '' : undefined;
      if (regenerate && (!reason || reason.trim().length < 3)) {
        setGeneratingBarcode(false);
        return;
      }
      const { data } = await api.post('/barcodes/generate', {
        sku_id: genForm.sku_id || undefined,
        branch_id: genForm.branch_id || undefined,
        imei: genForm.imei,
        imei2: genForm.imei2 || undefined,
        serial_number: genForm.serial_number || undefined,
        regenerate,
        reason,
      });
      setGeneratedDevice(data.device);
      showToast(
        data.created_new_device
          ? 'Device registered and Code 128 barcode generated!'
          : 'Code 128 barcode generated and linked to IMEI!',
        'success'
      );
      await loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setGeneratingBarcode(false);
    }
  };

  const logBarcodePrint = async (deviceId: string, action: 'PRINT' | 'DOWNLOAD' = 'PRINT', copies = 1) => {
    try {
      await api.post('/barcodes/print-log', { device_id: deviceId, action, copies });
    } catch {
      // non-blocking
    }
  };

  const updateDeviceBarcode = async (deviceId: string, auto_generate = false) => {
    try {
      const manual = manualBarcodes[deviceId]?.trim();
      await api.patch(`/devices/${deviceId}/barcode`, {
        barcode: auto_generate ? undefined : manual,
        auto_generate: auto_generate || !manual,
      });
      showToast('Device barcode updated.', 'success');
      await loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const printableDevices = devices.filter((d) => selectedBarcodeIds.includes(d.device_id));

  const visibleTabs: Array<[WarehouseTab, string]> = [
    ['dashboard', 'Dashboard'],
    ...(hasPermission('product_management')
      ? [['products', 'Product Registration'] as [WarehouseTab, string]]
      : []),
    ...(hasPermission('inventory_management') ? [['inventory', 'Inventory'] as [WarehouseTab, string]] : []),
    ...(hasPermission('inventory_management') ? [['allocation', 'Stock Allocation'] as [WarehouseTab, string]] : []),
    ...(hasPermission('barcode_management') ? [['barcodes', 'Barcode Generator'] as [WarehouseTab, string]] : []),
    ...(hasPermission('damaged_stock') ? [['damaged', `Damaged (${stats.damaged})`] as [WarehouseTab, string]] : []),
    ...(hasPermission('warehouse_reports') ? [['reports', 'Reports'] as [WarehouseTab, string]] : []),
  ];

  return (
    <Layout title="Warehouse & Inventory Operations" breadcrumb={['Warehouse Management', tab]}>
      {/* DASHBOARD */}
      {tab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="erp-card p-4">
              <div className="text-[11px] text-[var(--text-muted)]">Total Devices</div>
              <div className="text-2xl font-bold">{stats.total}</div>
            </div>
            <div className="erp-card p-4">
              <div className="text-[11px] text-[var(--text-muted)]">Available</div>
              <div className="text-2xl font-bold text-emerald-400">{stats.available}</div>
            </div>
            <div className="erp-card p-4">
              <div className="text-[11px] text-[var(--text-muted)]">Reserved</div>
              <div className="text-2xl font-bold text-amber-400">{stats.reserved}</div>
            </div>
            <div className="erp-card p-4">
              <div className="text-[11px] text-[var(--text-muted)]">In-Transit</div>
              <div className="text-2xl font-bold text-cyan-400">{stats.inTransit}</div>
            </div>
            <div className="erp-card p-4">
              <div className="text-[11px] text-[var(--text-muted)]">Sold</div>
              <div className="text-2xl font-bold text-indigo-400">{stats.sold}</div>
            </div>
            <div className="erp-card p-4">
              <div className="text-[11px] text-[var(--text-muted)]">Damaged / Hold</div>
              <div className="text-2xl font-bold text-rose-400">{stats.damaged}</div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="erp-card p-5 space-y-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Boxes className="w-4 h-4 text-cyan-400" />
                Warehouse & Branch Stock Distribution
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                {branches.map((b) => {
                  const bDevs = devices.filter((d) => d.branch_id === b.branch_id);
                  const avail = bDevs.filter((d) => d.state === 'AVAILABLE').length;
                  return (
                    <div key={b.branch_id} className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] flex justify-between items-center gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{b.name}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{b.code} • {b.type}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-emerald-400">{avail} Available</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{bDevs.length} total units</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="erp-card p-5 space-y-3">
              <h3 className="font-bold text-sm flex items-center gap-2 text-amber-400">
                <AlertTriangle className="w-4 h-4" />
                Low-Stock Product Alerts ({lowStockSkus.length})
              </h3>
              {lowStockSkus.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)] py-6 text-center">All product models are above threshold.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 text-xs">
                  {lowStockSkus.map((s) => (
                    <div key={s.sku_id} className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 flex justify-between items-center gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{s.brand} {s.model} ({s.ram}/{s.storage})</div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">{s.variant_code} • {s.colour}</div>
                      </div>
                      <span className="font-bold text-amber-400 shrink-0">
                        {s._count?.devices ?? 0} / {s.low_stock_threshold}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PRODUCT MANAGEMENT (PHASE 3) */}
      {tab === 'products' && (
        <div className="space-y-6">
          {/* Two-Column Top Section: Add Vivo Product Model (Left) & Register Physical Stock (Right) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
            {/* LEFT SECTION: Add Vivo Product Model */}
            <form
              id="add-product-model-form"
              onSubmit={handleSaveSku}
              className="erp-card p-5 space-y-4 flex flex-col justify-between bg-[#0f172a]/95 border border-slate-800/90"
            >
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-800/80">
                  <div>
                    <h3 className="font-bold text-sm flex items-center gap-2 text-cyan-400">
                      <Package className="w-4 h-4" />
                      {editingSku ? `Edit ${editingSku.variant_code}` : 'Add Vivo Product Model'}
                    </h3>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      Register a Vivo product model with Cost, Wholesale/Dealer, and Retail pricing.
                    </p>
                  </div>
                  {editingSku && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSku(null);
                        setSkuForm({
                          variant_code: '',
                          brand: 'Vivo',
                          model: '',
                          category: 'Smartphone',
                          ram: '8GB',
                          storage: '128GB',
                          colour: '',
                          description: '',
                          low_stock_threshold: '3',
                          cost_price: '',
                          retail_price: '',
                          dealer_price: '',
                          initial_stock_qty: '0',
                          identification_method: 'AUTO_INTERNAL_ID',
                          imeisText: '',
                          available_units: '',
                        });
                      }}
                      className="erp-btn-ghost text-xs shrink-0"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">Variant Code *</label>
                    <input
                      required
                      placeholder="e.g. VV-Y200E-8-128-BLK"
                      value={skuForm.variant_code}
                      onChange={(e) => setSkuForm({ ...skuForm, variant_code: e.target.value })}
                      className="erp-input w-full text-xs h-9 mt-1 font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">Brand *</label>
                    <input
                      required
                      placeholder="Vivo"
                      value={skuForm.brand}
                      onChange={(e) => setSkuForm({ ...skuForm, brand: e.target.value })}
                      className="erp-input w-full text-xs h-9 mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">Category *</label>
                    <select
                      value={skuForm.category}
                      onChange={(e) => setSkuForm({ ...skuForm, category: e.target.value })}
                      className="erp-input w-full text-xs h-9 mt-1"
                    >
                      <option value="Smartphone">Smartphone</option>
                      <option value="5G Flagship">5G Flagship</option>
                      <option value="Budget Series">Budget Series</option>
                      <option value="Charger">Charger</option>
                      <option value="Earphones">Earphones</option>
                      <option value="Accessories">Accessories</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">Model Name *</label>
                    <input
                      required
                      placeholder="e.g. Y200e 5G"
                      value={skuForm.model}
                      onChange={(e) => setSkuForm({ ...skuForm, model: e.target.value })}
                      className="erp-input w-full text-xs h-9 mt-1"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">RAM</label>
                    <input
                      placeholder="e.g. 8GB"
                      value={skuForm.ram}
                      onChange={(e) => setSkuForm({ ...skuForm, ram: e.target.value })}
                      className="erp-input w-full text-xs h-9 mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">Storage</label>
                    <input
                      placeholder="e.g. 128GB"
                      value={skuForm.storage}
                      onChange={(e) => setSkuForm({ ...skuForm, storage: e.target.value })}
                      className="erp-input w-full text-xs h-9 mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">Colour</label>
                    <input
                      placeholder="e.g. Black"
                      value={skuForm.colour}
                      onChange={(e) => setSkuForm({ ...skuForm, colour: e.target.value })}
                      className="erp-input w-full text-xs h-9 mt-1"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">Cost Price (₹) *</label>
                    <input
                      required
                      type="number"
                      min="1"
                      step="0.01"
                      placeholder="15000"
                      value={skuForm.cost_price}
                      onChange={(e) => setSkuForm({ ...skuForm, cost_price: e.target.value })}
                      className="erp-input w-full text-xs h-9 mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-cyan-300">Wholesale / Dealer (₹)</label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      placeholder="16000"
                      value={skuForm.dealer_price}
                      onChange={(e) => setSkuForm({ ...skuForm, dealer_price: e.target.value })}
                      className="erp-input w-full text-xs h-9 mt-1 border-cyan-500/30"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-emerald-400">Retail Price (₹)</label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      placeholder="18000"
                      value={skuForm.retail_price}
                      onChange={(e) => setSkuForm({ ...skuForm, retail_price: e.target.value })}
                      className="erp-input w-full text-xs h-9 mt-1 border-emerald-500/35 text-emerald-300"
                    />
                  </div>
                  {!editingSku ? (
                    <div>
                      <label className="text-[11px] font-medium text-[var(--text-secondary)]">Initial Quantity</label>
                      <input
                        type="number"
                        min="0"
                        max="1000"
                        placeholder="0"
                        value={skuForm.initial_stock_qty}
                        onChange={(e) =>
                          setSkuForm({
                            ...skuForm,
                            initial_stock_qty: e.target.value,
                            identification_method: 'AUTO_INTERNAL_ID',
                          })
                        }
                        className="erp-input w-full text-xs h-9 mt-1"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="text-[11px] font-medium text-[var(--text-secondary)]">Available Units</label>
                      <input
                        type="number"
                        min="0"
                        value={skuForm.available_units}
                        onChange={(e) => setSkuForm({ ...skuForm, available_units: e.target.value })}
                        className="erp-input w-full text-xs h-9 mt-1"
                      />
                    </div>
                  )}
                </div>

                {/* Live Pricing Tier & Margin Indicator */}
                {(skuForm.cost_price || skuForm.dealer_price || skuForm.retail_price) && (() => {
                  const c = Number(skuForm.cost_price || 0);
                  const w = Number(skuForm.dealer_price || 0);
                  const r = Number(skuForm.retail_price || 0);
                  const wLowerThanCost = w > 0 && c > 0 && w < c;
                  const rLowerThanWholesale = r > 0 && w > 0 && r < w;
                  const rLowerThanCost = r > 0 && c > 0 && r < c;
                  const hasWarning = wLowerThanCost || rLowerThanWholesale || rLowerThanCost;
                  return (
                    <div
                      className={`rounded-lg px-3 py-2 text-[11px] border flex flex-wrap items-center justify-between gap-2 ${
                        hasWarning
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                          : 'bg-slate-900/80 border-slate-800 text-[var(--text-muted)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span>Cost: <strong className="text-slate-200">{c > 0 ? formatINR(c) : '—'}</strong></span>
                        <span>→</span>
                        <span>Wholesale: <strong className="text-cyan-300">{w > 0 ? formatINR(w) : '—'}</strong></span>
                        <span>→</span>
                        <span>Retail: <strong className="text-emerald-400">{r > 0 ? formatINR(r) : '—'}</strong></span>
                      </div>
                      {hasWarning ? (
                        <span className="font-semibold text-amber-300">
                          {rLowerThanWholesale
                            ? 'Warning: Retail Price is below Wholesale Price'
                            : wLowerThanCost
                            ? 'Warning: Wholesale Price is below Cost Price'
                            : 'Warning: Retail Price is below Cost Price'}
                        </span>
                      ) : (
                        c > 0 && r > c && (
                          <span className="text-emerald-400 font-medium">
                            Retail Margin: +{formatINR(r - c)}
                          </span>
                        )
                      )}
                    </div>
                  );
                })()}

                {!editingSku && Number(skuForm.initial_stock_qty || 0) > 0 && (
                  <div className="rounded-lg px-3 py-2 text-[11px] bg-cyan-500/10 border border-cyan-500/25 text-cyan-300 flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Auto-generates <strong>{skuForm.initial_stock_qty}</strong> unique Internal ID(s) on registration.
                    </span>
                  </div>
                )}

                {lastCreatedSkuIds && (
                  <div className="rounded-lg p-2.5 bg-emerald-500/10 border border-emerald-500/30 text-[11px] space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-emerald-300">
                        Generated Internal IDs for {lastCreatedSkuIds.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => setLastCreatedSkuIds(null)}
                        className="text-slate-400 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {lastCreatedSkuIds.ids.map((id) => (
                        <span key={id} className="px-2 py-0.5 rounded bg-slate-900/90 border border-emerald-500/30 font-mono text-emerald-300">
                          {id}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg px-5 h-9 text-xs font-semibold text-white bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:brightness-110 shadow-md shadow-indigo-500/25 transition w-full sm:w-auto"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  {editingSku ? 'Update Product Model' : 'Register Product Model'}
                </button>
              </div>
            </form>

            {/* RIGHT SECTION: Register Physical Stock */}
            <form
              onSubmit={handleRegisterPhysicalStock}
              className="erp-card p-5 space-y-4 flex flex-col justify-between bg-[#0f172a]/95 border border-slate-800/90"
            >
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-800/80">
                  <div>
                    <h3 className="font-bold text-sm flex items-center gap-2 text-cyan-400">
                      <Boxes className="w-4 h-4" />
                      Register Physical Stock
                    </h3>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      Select a registered product, enter device count, and register IMEI / barcode with mandatory auto-generated Internal IDs.
                    </p>
                  </div>
                </div>

                {/* Product Autocomplete Search & Quantity */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                  <div className="sm:col-span-8 relative">
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Product Model Search (Autocomplete) *
                    </label>
                    <div className="relative mt-1">
                      <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Search by model, variant code, or colour..."
                        value={stockSkuSearch}
                        onFocus={() => setStockAutocompleteOpen(true)}
                        onBlur={() => setTimeout(() => setStockAutocompleteOpen(false), 160)}
                        onChange={(e) => {
                          setStockSkuSearch(e.target.value);
                          setStockAutocompleteOpen(true);
                        }}
                        className="erp-input w-full text-xs h-9 pl-8 pr-7"
                      />
                      {stockSkuSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setStockSkuSearch('');
                            setStockSkuId('');
                            setStockAutocompleteOpen(true);
                          }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {stockAutocompleteOpen && (
                        <div className="absolute z-30 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-lg bg-[#0b1224] border border-slate-700 shadow-xl divide-y divide-slate-800/80">
                          {autocompleteSkus.length === 0 ? (
                            <div className="px-3 py-2.5 text-xs text-[var(--text-muted)]">
                              No matching active product models found.
                            </div>
                          ) : (
                            autocompleteSkus.map((s) => (
                              <button
                                key={s.sku_id}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setStockSkuId(s.sku_id);
                                  setStockSkuSearch(`${s.brand} ${s.model} (${s.variant_code})`);
                                  setStockAutocompleteOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 text-xs hover:bg-cyan-500/10 flex items-center justify-between gap-2 ${
                                  s.sku_id === stockSkuId ? 'bg-cyan-500/15' : ''
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-100 truncate">
                                    {s.brand} {s.model}
                                  </div>
                                  <div className="text-[10px] font-mono text-cyan-400 truncate">
                                    {s.variant_code} • {s.ram}/{s.storage} • {s.colour}
                                  </div>
                                </div>
                                <span className="shrink-0 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                                  Avail: {s._count?.devices ?? 0}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="sm:col-span-4">
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Physical Devices *
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={stockQty}
                      onChange={(e) => {
                        const q = Math.min(100, Math.max(1, Number(e.target.value || 1)));
                        setStockQty(e.target.value);
                        setStockRows((prev) =>
                          Array.from({ length: q }, (_, i) => prev[i] || { imei1: '', barcode: '' })
                        );
                      }}
                      className="erp-input w-full text-xs h-9 mt-1"
                    />
                  </div>
                </div>

                {/* Selected Product Pill */}
                {selectedStockSku && (
                  <div className="rounded-lg px-3 py-2 bg-slate-900/90 border border-cyan-500/25 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">
                        {selectedStockSku.brand} {selectedStockSku.model}
                      </span>
                      <span className="font-mono text-cyan-400">{selectedStockSku.variant_code}</span>
                      <span className="text-[var(--text-muted)]">
                        ({selectedStockSku.category} • {selectedStockSku.ram} / {selectedStockSku.storage} / {selectedStockSku.colour})
                      </span>
                    </div>
                    <span className="text-emerald-400 font-semibold">
                      In Stock: {selectedStockSku._count?.devices ?? 0}
                    </span>
                  </div>
                )}

                {/* Device Rows Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    Device Entries ({stockRows.length}) — Unique Internal ID auto-generated for every unit
                  </span>
                  <button
                    type="button"
                    onClick={handleAutoFillAllImeis}
                    title="Auto-generate valid 15-digit Luhn IMEIs for empty rows"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 transition"
                  >
                    <Sparkles className="w-3 h-3" />
                    Auto-Generate IMEIs
                  </button>
                </div>

                {/* Device Input Rows */}
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {stockRows.map((row, idx) => {
                    const previewInternalId = `${nextInternalIdStart.prefix}${String(
                      nextInternalIdStart.nextNum + idx
                    ).padStart(4, '0')}`;
                    const imTrim = row.imei1.trim();
                    const bcTrim = row.barcode.trim();
                    const imDupInList =
                      imTrim !== '' &&
                      stockRows.some((r, rIdx) => rIdx !== idx && r.imei1.trim() === imTrim);
                    const imDupInDb = imTrim !== '' && existingImeisSet.has(imTrim);
                    const bcDupInList =
                      bcTrim !== '' &&
                      stockRows.some((r, rIdx) => rIdx !== idx && r.barcode.trim() === bcTrim);
                    const bcDupInDb = bcTrim !== '' && existingBarcodesSet.has(bcTrim);

                    return (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2 rounded-lg bg-[#131d35] border border-slate-800 text-xs"
                      >
                        <div className="sm:col-span-3 flex items-center gap-1.5 min-w-0">
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-mono text-[10px] font-semibold truncate">
                            #{idx + 1} {previewInternalId}
                          </span>
                        </div>
                        <div className="sm:col-span-5 flex items-center gap-1">
                          <input
                            placeholder="IMEI (15-digit phone IMEI)"
                            value={row.imei1}
                            onChange={(e) => {
                              const next = [...stockRows];
                              next[idx].imei1 = e.target.value;
                              setStockRows(next);
                            }}
                            className={`erp-input w-full text-xs font-mono h-8 ${
                              imDupInList || imDupInDb ? 'border-rose-500 text-rose-300' : ''
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => handleAutoFillRowImei(idx)}
                            title="Auto-generate valid Luhn IMEI"
                            className="shrink-0 px-2 h-8 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 text-[10px] font-semibold"
                          >
                            Auto
                          </button>
                        </div>
                        <div className="sm:col-span-4">
                          <input
                            placeholder="Barcode (optional)"
                            value={row.barcode}
                            onChange={(e) => {
                              const next = [...stockRows];
                              next[idx].barcode = e.target.value;
                              setStockRows(next);
                            }}
                            className={`erp-input w-full text-xs font-mono h-8 ${
                              bcDupInList || bcDupInDb ? 'border-rose-500 text-rose-300' : ''
                            }`}
                          />
                        </div>
                        {(imDupInList || imDupInDb || bcDupInList || bcDupInDb) && (
                          <div className="sm:col-span-12 text-[10px] text-rose-400 font-medium">
                            {imDupInDb
                              ? `IMEI ${imTrim} is already registered in the database.`
                              : imDupInList
                              ? `Duplicate IMEI ${imTrim} in this batch.`
                              : bcDupInDb
                              ? `Barcode ${bcTrim} is already registered in the database.`
                              : `Duplicate barcode ${bcTrim} in this batch.`}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Last Registered Devices Confirmation */}
                {lastRegisteredBatch && lastRegisteredBatch.devices.length > 0 && (
                  <div className="rounded-lg p-3 bg-emerald-500/10 border border-emerald-500/30 text-[11px] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Registered {lastRegisteredBatch.devices.length} unit(s) — {lastRegisteredBatch.skuLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => setLastRegisteredBatch(null)}
                        className="text-slate-400 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="max-h-28 overflow-y-auto space-y-1">
                      {lastRegisteredBatch.devices.map((d) => (
                        <div
                          key={d.device_id}
                          className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 rounded bg-slate-900/90 border border-slate-800 font-mono text-[10px]"
                        >
                          <span className="text-cyan-300 font-semibold">ID: {d.serial_number || '—'}</span>
                          <span className="text-slate-300">IMEI: {d.imeis?.[0]?.imei || '—'}</span>
                          <span className="text-slate-400">BC: {d.barcode || '—'}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={registeringDevices || !stockSkuId}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg px-5 h-9 text-xs font-semibold text-white bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:brightness-110 shadow-md shadow-indigo-500/25 transition disabled:opacity-50 w-full sm:w-auto"
                >
                  <Boxes className="w-3.5 h-3.5" />
                  {registeringDevices ? 'Registering...' : `Register Device(s) (${stockRows.length})`}
                </button>
              </div>
            </form>
          </div>

          {/* BOTTOM SECTION: Product Catalogue */}
          <div className="erp-card p-5 space-y-4 w-full bg-[#0f172a]/95 border border-slate-800/90">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-cyan-400">
                  Product Catalogue ({filteredSkus.length})
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Live database inventory synced across Warehouse, Wholesale, and Retail POS.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search model, variant code, colour..."
                    className="erp-input text-xs h-8 pl-8 pr-7 w-60"
                  />
                  {productSearch && (
                    <button
                      type="button"
                      onClick={() => setProductSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="erp-input text-xs h-8"
                >
                  <option value="ALL">All Categories</option>
                  {productCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-800/80">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#0b1224] text-[var(--text-muted)] border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">Model & Variant</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Specifications</th>
                    <th className="py-2.5 px-3 text-right">Cost Price</th>
                    <th className="py-2.5 px-3 text-right">Wholesale / Dealer Price</th>
                    <th className="py-2.5 px-3 text-right text-emerald-400">Retail Price</th>
                    <th className="py-2.5 px-3 text-right">Available Units</th>
                    <th className="py-2.5 px-3 text-center">Edit</th>
                    <th className="py-2.5 px-3 text-center">Delete</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredSkus.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-[var(--text-muted)]">
                        No products match your search or category filter.
                      </td>
                    </tr>
                  ) : (
                    filteredSkus.map((s) => {
                      const retailRule = s.price_rules?.find((r: any) => r.channel === 'RETAIL' && r.min_qty === 1);
                      const dealerRule = s.price_rules?.find((r: any) => r.channel === 'DEALER' && r.min_qty === 1);
                      const summary = s.stock_summary;
                      return (
                        <tr key={s.sku_id} className="hover:bg-white/[0.03] transition-colors">
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-100 flex items-center gap-1.5">
                              {s.brand} {s.model}
                              {!s.is_active && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 text-[10px] font-semibold">
                                  Inactive
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-cyan-400">{s.variant_code}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded-md bg-slate-800/90 text-slate-300 text-[11px]">
                              {s.category || 'Smartphone'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            {s.ram} • {s.storage} • {s.colour}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium text-slate-200">
                            {formatINR(s.cost_price)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium text-cyan-300">
                            {dealerRule ? formatINR(dealerRule.price) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-emerald-400">
                            {retailRule ? formatINR(retailRule.price) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="font-bold text-emerald-400">{s._count?.devices ?? 0}</div>
                            {summary && (summary.reserved > 0 || summary.sold > 0 || summary.on_hold > 0) && (
                              <div className="text-[10px] text-[var(--text-muted)]">
                                {summary.reserved > 0 ? `Res: ${summary.reserved} ` : ''}
                                {summary.sold > 0 ? `Sold: ${summary.sold} ` : ''}
                                {summary.on_hold > 0 ? `Hold: ${summary.on_hold}` : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              title="Edit Product Model"
                              onClick={() => {
                                setEditingSku(s);
                                setSkuForm({
                                  variant_code: s.variant_code,
                                  brand: s.brand,
                                  model: s.model,
                                  category: s.category || 'Smartphone',
                                  ram: s.ram,
                                  storage: s.storage,
                                  colour: s.colour,
                                  description: s.description || '',
                                  low_stock_threshold: String(s.low_stock_threshold ?? 3),
                                  cost_price: String(s.cost_price),
                                  retail_price: retailRule ? String(retailRule.price) : '',
                                  dealer_price: dealerRule ? String(dealerRule.price) : '',
                                  initial_stock_qty: '0',
                                  identification_method: 'AUTO_INTERNAL_ID',
                                  imeisText: '',
                                  available_units: String(s.stock_summary?.warehouse_available ?? s._count?.devices ?? 0),
                                });
                                document.getElementById('add-product-model-form')?.scrollIntoView({ behavior: 'smooth' });
                              }}
                              className="inline-flex items-center justify-center p-1.5 rounded-lg hover:bg-cyan-500/15 text-cyan-400 transition"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              title={s.is_active ? 'Delete / Deactivate Product' : 'Reactivate Product'}
                              onClick={() => setDeleteTarget(s)}
                              className="inline-flex items-center justify-center p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-400 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* INDIVIDUAL DEVICE REGISTRATION & STOCK RECEIVING (PHASE 4) */}
      {/* INVENTORY MANAGEMENT (CENTRAL WAREHOUSE + DEVICES) */}
      {tab === 'inventory' && (
        <div className="space-y-4">
          {/* Central Warehouse Inventory Summary */}
          <div className="erp-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm">Central Warehouse Inventory</h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Track total, available, allocated, and sold stock per product. Increase stock anytime with auto-generated demo IMEIs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('allocation')}
                className="erp-btn-primary text-xs py-1.5 px-3"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" /> Allocate Stock
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="py-2 pr-3">Product Name</th>
                    <th className="py-2 pr-3">Model</th>
                    <th className="py-2 pr-3 text-right">Total Stock</th>
                    <th className="py-2 pr-3 text-right">Available Stock</th>
                    <th className="py-2 pr-3 text-right">Allocated to Retail</th>
                    <th className="py-2 pr-3 text-right">Allocated to Wholesale</th>
                    <th className="py-2 pr-3 text-right">Sold Stock</th>
                    <th className="py-2 pr-3">Stock Status</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {skus.filter((s) => s.is_active).map((s) => {
                    const sum = s.stock_summary || {};
                    const total = sum.total ?? 0;
                    const whAvail = sum.warehouse_available ?? 0;
                    const retAlloc = sum.retail_allocated ?? 0;
                    const whsAlloc = sum.wholesale_allocated ?? 0;
                    const sold = (sum.sold ?? 0) + (sum.at_dealer ?? 0);
                    const threshold = s.low_stock_threshold ?? 3;
                    const statusLabel = whAvail === 0 ? 'Out of Stock' : whAvail <= threshold ? 'Low Stock' : 'In Stock';
                    const statusCls =
                      whAvail === 0
                        ? 'bg-rose-500/15 text-rose-400'
                        : whAvail <= threshold
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-400';
                    return (
                      <tr key={s.sku_id} className="hover:bg-white/5">
                        <td className="py-2 pr-3 font-semibold">{s.brand} {s.model}</td>
                        <td className="py-2 pr-3">
                          <div className="font-mono text-cyan-400">{s.variant_code}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">{s.ram}/{s.storage} • {s.colour}</div>
                        </td>
                        <td className="py-2 pr-3 text-right font-semibold">{total}</td>
                        <td className="py-2 pr-3 text-right font-bold text-cyan-300">{whAvail}</td>
                        <td className="py-2 pr-3 text-right text-emerald-400">{retAlloc}</td>
                        <td className="py-2 pr-3 text-right text-purple-400">{whsAlloc}</td>
                        <td className="py-2 pr-3 text-right text-indigo-400">{sold}</td>
                        <td className="py-2 pr-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusCls}`}>
                            {statusLabel}
                          </span>
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setAddStockSku(s);
                              setAddStockQty('10');
                            }}
                            className="erp-btn-ghost text-xs py-1 px-2 text-cyan-300 border-cyan-500/30"
                          >
                            <Plus className="w-3 h-3" /> Add Stock
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <BarcodeScannerPanel
            scanning={invScanning}
            onToggleScanning={setInvScanning}
            feedback={invScanFeedback}
            placeholder="Scan device Code 128 barcode or enter IMEI to identify..."
            onScan={async (code) => {
              try {
                const res = await api.get(`/devices/lookup?code=${encodeURIComponent(code)}`);
                const d = res.data;
                setIdentifiedDevice(d);
                setSearch(d.matched_barcode || d.matched_imei || code);
                setInvScanFeedback({
                  type: 'success',
                  message: `Identified: ${d.device.sku.brand} ${d.device.sku.model} (${d.device.sku.variant_code}) — IMEI ${d.matched_imei} • Status: ${d.device.state}`,
                });
              } catch (err) {
                setIdentifiedDevice(null);
                setInvScanFeedback({ type: 'error', message: getApiError(err) });
              }
            }}
          />

          {identifiedDevice && (
            <div className="erp-card p-4 border-cyan-500/30 bg-cyan-500/5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="font-bold text-sm text-cyan-300">
                  {identifiedDevice.device.sku.brand} {identifiedDevice.device.sku.model}{' '}
                  <span className="font-mono text-xs text-[var(--text-muted)]">({identifiedDevice.device.sku.variant_code})</span>
                </div>
                <div className="text-[var(--text-secondary)] flex flex-wrap gap-x-4 gap-y-1">
                  <span>Specs: <strong>{identifiedDevice.device.sku.ram}/{identifiedDevice.device.sku.storage} • {identifiedDevice.device.sku.colour}</strong></span>
                  <span>IMEI: <strong className="font-mono">{identifiedDevice.device.imeis?.map((i: any) => i.imei).join(' / ')}</strong></span>
                  <span>Barcode: <strong className="font-mono text-cyan-400">{identifiedDevice.device.barcode || '—'}</strong></span>
                  <span>Branch: <strong>{identifiedDevice.device.branch?.code}</strong></span>
                  <span>Dept: <strong>{identifiedDevice.device.current_department}</strong></span>
                  <span>Status: <strong className="text-emerald-400">{identifiedDevice.device.state}</strong></span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIdentifiedDevice(null);
                  setInvScanFeedback(null);
                  setSearch('');
                }}
                className="erp-btn-ghost text-xs"
              >
                Clear Scan
              </button>
            </div>
          )}

        <div className="erp-card p-5 space-y-4">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <h3 className="font-bold text-sm">Individual Device Inventory ({filteredDevices.length})</h3>
            <div className="flex flex-wrap gap-2">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search IMEI, Barcode, Model..."
                className="erp-input text-xs w-56"
              />
              <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="erp-input text-xs">
                <option value="ALL">All Branches</option>
                {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.code}</option>)}
              </select>
              <select value={skuFilter} onChange={(e) => setSkuFilter(e.target.value)} className="erp-input text-xs">
                <option value="ALL">All Models</option>
                {skus.filter((s) => !s.is_accessory).map((s) => <option key={s.sku_id} value={s.sku_id}>{s.model}</option>)}
              </select>
              <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} className="erp-input text-xs">
                <option value="ALL">All States</option>
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="RESERVED">RESERVED</option>
                <option value="IN_TRANSIT">IN_TRANSIT</option>
                <option value="SOLD">SOLD</option>
                <option value="ON_HOLD">ON_HOLD</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 pr-3">Internal Unit ID</th>
                  <th className="py-2 pr-3">IMEIs</th>
                  <th className="py-2 pr-3">Barcode</th>
                  <th className="py-2 pr-3">Location</th>
                  <th className="py-2 pr-3">Cost</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Hold / Clear</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredDevices.map((d) => (
                  <tr key={d.device_id} className="hover:bg-white/5">
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold">{d.sku?.brand} {d.sku?.model}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{d.sku?.variant_code}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-cyan-300">{d.serial_number || '—'}</td>
                    <td className="py-2.5 pr-3 font-mono">{d.imeis?.length ? d.imeis.map((i: any) => i.imei).join(' / ') : '—'}</td>
                    <td className="py-2.5 pr-3 font-mono text-cyan-400">{d.barcode || 'Not generated'}</td>
                    <td className="py-2.5 pr-3">{d.branch?.code} • {d.current_department}</td>
                    <td className="py-2.5 pr-3">{formatINR(d.cost_snapshot)}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          d.state === 'AVAILABLE'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : d.state === 'RESERVED'
                            ? 'bg-amber-500/15 text-amber-400'
                            : d.state === 'IN_TRANSIT'
                            ? 'bg-cyan-500/15 text-cyan-400'
                            : d.state === 'SOLD'
                            ? 'bg-indigo-500/15 text-indigo-400'
                            : d.state === 'ON_HOLD'
                            ? 'bg-rose-500/15 text-rose-400'
                            : 'bg-white/10'
                        }`}
                      >
                        {d.state === 'ON_HOLD' && d.hold_reason?.startsWith('DAMAGED:') ? 'DAMAGED' : d.state}
                      </span>
                    </td>
                    <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setStatusTarget(d);
                          setStatusForm({
                            status: d.state === 'ON_HOLD' && d.hold_reason?.startsWith('DAMAGED:') ? 'DAMAGED' : d.state,
                            reason: '',
                          });
                        }}
                        className="erp-btn-ghost py-1 px-2 text-xs text-cyan-300 border-cyan-500/30"
                      >
                        Edit Status
                      </button>
                      {(d.state === 'AVAILABLE' || d.state === 'ON_HOLD') && (
                        <button onClick={() => toggleHold(d)} className="erp-btn-ghost py-1 px-2 text-xs">
                          {d.state === 'ON_HOLD' ? 'Clear Hold' : 'Mark Damaged'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </div>
      )}

      {/* BARCODE GENERATOR & MANAGEMENT */}
      {tab === 'barcodes' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            <form onSubmit={(e) => handleManualGenerateBarcode(e, false)} className="erp-card p-5 space-y-3 flex flex-col">
              <div>
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-cyan-400" />
                  Manual Barcode Generator (Code 128)
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Select a Vivo model, enter the manufacturer IMEI, and manually generate a permanent Code 128 label.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] text-[var(--text-muted)]">Vivo Product / Model</label>
                  <select
                    required
                    value={genForm.sku_id}
                    onChange={(e) => setGenForm({ ...genForm, sku_id: e.target.value })}
                    className="erp-input w-full text-xs mt-1"
                  >
                    {skus.filter((s) => !s.is_accessory).map((s) => (
                      <option key={s.sku_id} value={s.sku_id}>
                        {s.brand} {s.model} ({s.ram}/{s.storage} {s.colour})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-[var(--text-muted)]">Warehouse / Branch</label>
                  <select
                    required
                    value={genForm.branch_id}
                    onChange={(e) => setGenForm({ ...genForm, branch_id: e.target.value })}
                    className="erp-input w-full text-xs mt-1"
                  >
                    {branches.map((b) => (
                      <option key={b.branch_id} value={b.branch_id}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] text-[var(--text-muted)]">Manufacturer IMEI 1 *</label>
                  <input
                    required
                    placeholder="e.g. 867530912345678"
                    value={genForm.imei}
                    onChange={(e) => setGenForm({ ...genForm, imei: e.target.value })}
                    className="erp-input w-full text-xs font-mono mt-1"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[var(--text-muted)]">IMEI 2 (Optional)</label>
                  <input
                    placeholder="Optional dual-SIM IMEI"
                    value={genForm.imei2}
                    onChange={(e) => setGenForm({ ...genForm, imei2: e.target.value })}
                    className="erp-input w-full text-xs font-mono mt-1"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] text-[var(--text-muted)]">Serial Number (Optional)</label>
                <input
                  placeholder="Manufacturer Serial Number"
                  value={genForm.serial_number}
                  onChange={(e) => setGenForm({ ...genForm, serial_number: e.target.value })}
                  className="erp-input w-full text-xs font-mono mt-1"
                />
              </div>

              <div className="mt-auto flex flex-wrap gap-2 pt-1">
                <button type="submit" disabled={generatingBarcode} className="erp-btn-primary text-xs px-5">
                  <QrCode className="w-4 h-4" />
                  {generatingBarcode ? 'Generating...' : 'Generate Barcode'}
                </button>
                <button
                  type="button"
                  disabled={generatingBarcode || !genForm.imei.trim()}
                  onClick={(e) => handleManualGenerateBarcode(e as any, true)}
                  className="erp-btn-ghost text-xs text-amber-300 border-amber-500/30"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Authorized Regenerate
                </button>
              </div>
            </form>

            <div className="erp-card p-5 space-y-3">
              <h3 className="font-bold text-sm">Generated Barcode Preview</h3>
              {!generatedDevice ? (
                <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                  Enter an IMEI and click <strong>Generate Barcode</strong> to preview, print, or download the Code 128 label.
                </div>
              ) : (
                <BarcodeLabelCard
                  brand={generatedDevice.sku?.brand}
                  model={generatedDevice.sku?.model}
                  variantCode={generatedDevice.sku?.variant_code}
                  specs={`${generatedDevice.sku?.ram}/${generatedDevice.sku?.storage} • ${generatedDevice.sku?.colour}`}
                  imei={generatedDevice.imeis?.[0]?.imei || genForm.imei}
                  serialNumber={generatedDevice.serial_number}
                  barcode={generatedDevice.barcode || generatedDevice.imeis?.[0]?.imei}
                  onPrint={() => {
                    logBarcodePrint(generatedDevice.device_id, 'PRINT');
                    window.print();
                  }}
                  onDownload={() => logBarcodePrint(generatedDevice.device_id, 'DOWNLOAD')}
                />
              )}
            </div>
          </div>

          <div className="erp-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm">Registered Device Barcodes ({filteredDevices.length})</h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Select devices to batch print Code 128 labels or assign barcodes to devices without one.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <select value={skuFilter} onChange={(e) => setSkuFilter(e.target.value)} className="erp-input text-xs">
                  <option value="ALL">All Products</option>
                  {skus.map((s) => (
                    <option key={s.sku_id} value={s.sku_id}>
                      {s.brand} {s.model} ({s.variant_code})
                    </option>
                  ))}
                </select>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Unit ID, IMEI, Barcode..."
                  className="erp-input text-xs w-52"
                />
                <button
                  type="button"
                  onClick={() => {
                    const unbarcoded = filteredDevices.filter((d) => !d.barcode).map((d) => d.device_id);
                    setSelectedBarcodeIds(unbarcoded);
                  }}
                  className="erp-btn-ghost text-xs py-1.5 px-3"
                >
                  Select Unbarcoded ({filteredDevices.filter((d) => !d.barcode).length})
                </button>
                <button
                  type="button"
                  disabled={selectedBarcodeIds.length === 0}
                  onClick={async () => {
                    try {
                      const res = await api.post('/barcodes/bulk-generate', { device_ids: selectedBarcodeIds });
                      showToast(`Generated barcodes for ${res.data.count} unit(s).`, 'success');
                      await loadAll();
                    } catch (err) {
                      showToast(getApiError(err), 'error');
                    }
                  }}
                  className="erp-btn-primary text-xs py-1.5 px-3 disabled:opacity-40"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Generate Selected ({selectedBarcodeIds.length})
                </button>
                <button
                  disabled={printableDevices.length === 0}
                  onClick={() => {
                    printableDevices.forEach((d) => logBarcodePrint(d.device_id, 'PRINT'));
                    window.print();
                  }}
                  className="erp-btn-ghost text-xs py-1.5 px-3 disabled:opacity-40"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Selected ({printableDevices.length})
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="py-2 pr-2">
                      <input
                        type="checkbox"
                        checked={filteredDevices.length > 0 && filteredDevices.slice(0, 50).every((d) => selectedBarcodeIds.includes(d.device_id))}
                        onChange={(e) => {
                          const visibleIds = filteredDevices.slice(0, 50).map((d) => d.device_id);
                          setSelectedBarcodeIds(e.target.checked ? visibleIds : []);
                        }}
                      />
                    </th>
                    <th className="py-2 pr-3">Product & Variant</th>
                    <th className="py-2 pr-3">Internal Unit ID</th>
                    <th className="py-2 pr-3">IMEI 1</th>
                    <th className="py-2 pr-3">Current Barcode</th>
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2 pr-3">Manual / Auto Assign</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredDevices.slice(0, 50).map((d) => (
                    <tr key={d.device_id} className="hover:bg-white/5">
                      <td className="py-2 pr-2">
                        <input
                          type="checkbox"
                          checked={selectedBarcodeIds.includes(d.device_id)}
                          onChange={() =>
                            setSelectedBarcodeIds((prev) =>
                              prev.includes(d.device_id) ? prev.filter((id) => id !== d.device_id) : [...prev, d.device_id]
                            )
                          }
                        />
                      </td>
                      <td className="py-2 pr-3 font-medium">
                        <div>{d.sku?.brand} {d.sku?.model}</div>
                        <div className="font-mono text-[10px] text-[var(--text-muted)]">{d.sku?.variant_code}</div>
                      </td>
                      <td className="py-2 pr-3 font-mono text-cyan-300">{d.serial_number || '—'}</td>
                      <td className="py-2 pr-3 font-mono">{d.imeis?.[0]?.imei || '—'}</td>
                      <td className="py-2 pr-3 font-mono text-cyan-400">{d.barcode || 'Not assigned'}</td>
                      <td className="py-2 pr-3 text-[11px] text-[var(--text-muted)]">{d.barcode_source || '—'}</td>
                      <td className="py-2 pr-3 flex gap-1.5 items-center">
                        <input
                          placeholder="Enter barcode..."
                          value={manualBarcodes[d.device_id] || ''}
                          onChange={(e) => setManualBarcodes({ ...manualBarcodes, [d.device_id]: e.target.value })}
                          className="erp-input text-xs w-36 font-mono"
                        />
                        <button onClick={() => updateDeviceBarcode(d.device_id, false)} className="erp-btn-ghost py-1 px-2 text-xs">
                          Save
                        </button>
                        <button onClick={() => updateDeviceBarcode(d.device_id, true)} className="erp-btn-ghost py-1 px-2 text-xs text-cyan-400" title="Generate Code 128 from IMEI">
                          <RefreshCw className="w-3.5 h-3.5" /> Generate
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {printableDevices.length > 0 && (
            <div className="erp-card p-5 space-y-3 print:border-0 print:shadow-none">
              <h4 className="font-bold text-xs uppercase text-[var(--text-muted)]">Printable Code 128 Barcode Labels</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {printableDevices.map((d) => (
                  <BarcodeLabelCard
                    key={d.device_id}
                    brand={d.sku?.brand}
                    model={d.sku?.model}
                    variantCode={d.sku?.variant_code}
                    specs={`${d.sku?.ram}/${d.sku?.storage} • ${d.sku?.colour}`}
                    imei={d.imeis?.[0]?.imei || ''}
                    serialNumber={d.serial_number}
                    barcode={d.barcode || d.imeis?.[0]?.imei || ''}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* DAMAGED STOCK */}
      {tab === 'damaged' && (
        <div className="erp-card p-5 space-y-4">
          <h3 className="font-bold text-sm flex items-center gap-2 text-rose-400">
            <AlertTriangle className="w-4 h-4" />
            Damaged / On-Hold Devices ({damagedDevices.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 pr-3">IMEI</th>
                  <th className="py-2 pr-3">Branch</th>
                  <th className="py-2 pr-3">Hold Reason</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {damagedDevices.map((d) => (
                  <tr key={d.device_id}>
                    <td className="py-2.5 pr-3 font-medium">{d.sku?.model}</td>
                    <td className="py-2.5 pr-3 font-mono">{d.imeis?.[0]?.imei}</td>
                    <td className="py-2.5 pr-3">{d.branch?.code}</td>
                    <td className="py-2.5 pr-3 text-rose-300">{d.hold_reason || 'On Hold'}</td>
                    <td className="py-2.5 text-right">
                      <button onClick={() => toggleHold(d)} className="erp-btn-primary py-1 px-2.5 text-xs">
                        Release to Available
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STOCK ALLOCATION & RETAIL THRESHOLD */}
      {tab === 'allocation' && <StockAllocationPanel onUpdated={loadAll} />}

      {/* WAREHOUSE REPORTS (MOVEMENT HISTORY + CSV) */}
      {tab === 'reports' && (
        <div className="erp-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <FileText className="w-4 h-4 text-cyan-400" />
              Stock Movement & Custody Audit ({movements.length})
            </h3>
            <button onClick={() => downloadFile('/reports/export/stock', 'vivo-warehouse-stock.csv')} className="erp-btn-ghost text-xs py-1.5 px-3">
              <Download className="w-3.5 h-3.5" /> Export Stock CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="py-2 pr-3">Date & Time</th>
                  <th className="py-2 pr-3">IMEI</th>
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">From → To</th>
                  <th className="py-2 pr-3">Employee</th>
                  <th className="py-2">Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {movements.map((m) => (
                  <tr key={m.movement_id}>
                    <td className="py-2 pr-3 text-[var(--text-muted)]">{new Date(m.moved_at).toLocaleString()}</td>
                    <td className="py-2 pr-3 font-mono">{m.device?.imeis?.[0]?.imei || '—'}</td>
                    <td className="py-2 pr-3">{m.sku?.model}</td>
                    <td className="py-2 pr-3">{m.source_type}</td>
                    <td className="py-2 pr-3">{m.fromBranch?.code || 'EXT'} → {m.toBranch?.code || 'SOLD'}</td>
                    <td className="py-2 pr-3">{m.actor?.name || 'System'}</td>
                    <td className="py-2 font-mono text-[11px] text-[var(--text-muted)]">{m.source_id.slice(0, 8)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {/* EDIT DEVICE STATUS MODAL */}
      {statusTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="erp-card p-5 w-full max-w-md space-y-3 border-cyan-500/30">
            <h3 className="font-bold text-sm text-cyan-300">Edit Device Status</h3>
            <div className="p-3 rounded-lg bg-[var(--bg-surface-2)] text-xs space-y-1">
              <div><span className="text-[var(--text-muted)]">Product Model:</span> <strong>{statusTarget.sku?.brand} {statusTarget.sku?.model}</strong></div>
              <div><span className="text-[var(--text-muted)]">IMEI / Device ID:</span> <span className="font-mono text-cyan-400">{statusTarget.imeis?.[0]?.imei || '—'}</span></div>
              <div><span className="text-[var(--text-muted)]">Barcode:</span> <span className="font-mono">{statusTarget.barcode || '—'}</span></div>
              <div>
                <span className="text-[var(--text-muted)]">Current Status:</span>{' '}
                <strong>{statusTarget.state === 'ON_HOLD' && statusTarget.hold_reason?.startsWith('DAMAGED:') ? 'DAMAGED' : statusTarget.state}</strong>
              </div>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)]">New Status</label>
              <select
                value={statusForm.status}
                onChange={(e) => setStatusForm((f) => ({ ...f, status: e.target.value }))}
                className="erp-input w-full text-xs mt-0.5"
              >
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="RESERVED">RESERVED</option>
                <option value="IN_TRANSIT">IN_TRANSIT</option>
                <option value="SOLD">SOLD</option>
                <option value="ON_HOLD">ON_HOLD</option>
                <option value="DAMAGED">DAMAGED</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)]">Reason for Change (required)</label>
              <textarea
                rows={2}
                required
                value={statusForm.reason}
                onChange={(e) => setStatusForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="Enter reason for status update..."
                className="erp-input w-full text-xs mt-0.5"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setStatusTarget(null)} className="erp-btn-ghost text-xs">
                Cancel
              </button>
              <button
                type="button"
                disabled={statusSaving || statusForm.reason.trim().length < 3}
                onClick={async () => {
                  setStatusSaving(true);
                  try {
                    await api.patch(`/devices/${statusTarget.device_id}/status`, {
                      status: statusForm.status,
                      reason: statusForm.reason.trim(),
                    });
                    showToast(`Device status updated to ${statusForm.status}.`, 'success');
                    setStatusTarget(null);
                    await loadAll();
                  } catch (err) {
                    showToast(getApiError(err), 'error');
                  } finally {
                    setStatusSaving(false);
                  }
                }}
                className="erp-btn-primary text-xs"
              >
                {statusSaving ? 'Updating...' : 'Update Status'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE / DEACTIVATE PRODUCT CONFIRMATION MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="erp-card p-5 w-full max-w-md space-y-3 border-rose-500/30">
            <h3 className="font-bold text-sm text-rose-400">
              {deleteTarget.is_active ? 'Delete or Deactivate Product' : 'Reactivate Product'}
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              {deleteTarget.is_active
                ? 'Are you sure you want to delete this product? Products with existing IMEIs or transaction history cannot be permanently deleted and should be deactivated instead.'
                : 'Reactivate this product so it appears again in new stock allocations and orders.'}
            </p>
            <div className="p-3 rounded-lg bg-[var(--bg-surface-2)] text-xs space-y-1">
              <div><span className="text-[var(--text-muted)]">Product:</span> <strong>{deleteTarget.brand} {deleteTarget.model}</strong></div>
              <div><span className="text-[var(--text-muted)]">Variant Code:</span> <span className="font-mono text-cyan-400">{deleteTarget.variant_code}</span></div>
              <div><span className="text-[var(--text-muted)]">Available Units:</span> <strong>{deleteTarget._count?.devices ?? 0}</strong></div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button type="button" onClick={() => setDeleteTarget(null)} className="erp-btn-ghost text-xs">
                Cancel
              </button>
              {deleteTarget.is_active ? (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.patch(`/skus/${deleteTarget.sku_id}`, { is_active: false });
                        showToast('Product deactivated.', 'success');
                        setDeleteTarget(null);
                        await loadAll();
                      } catch (err) {
                        showToast(getApiError(err), 'error');
                      }
                    }}
                    className="erp-btn-ghost text-xs text-amber-300 border-amber-500/40"
                  >
                    Deactivate
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api.delete(`/skus/${deleteTarget.sku_id}`);
                        showToast('Product deleted permanently.', 'success');
                        setDeleteTarget(null);
                        await loadAll();
                      } catch (err) {
                        showToast(getApiError(err), 'error');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                  >
                    Confirm Delete
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await api.patch(`/skus/${deleteTarget.sku_id}`, { is_active: true });
                      showToast('Product reactivated.', 'success');
                      setDeleteTarget(null);
                      await loadAll();
                    } catch (err) {
                      showToast(getApiError(err), 'error');
                    }
                  }}
                  className="erp-btn-primary text-xs"
                >
                  Reactivate
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {addStockSku && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleAddWarehouseStock} className="erp-card p-5 w-full max-w-md space-y-4 border-cyan-500/30">
            <div>
              <h3 className="font-bold text-sm">Add Central Warehouse Stock</h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {addStockSku.brand} {addStockSku.model} ({addStockSku.variant_code}) — Current Available:{' '}
                <strong className="text-cyan-300">{addStockSku.stock_summary?.warehouse_available ?? 0}</strong>
              </p>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)]">Additional Stock Quantity *</label>
              <input
                required
                type="number"
                min="1"
                max="1000"
                value={addStockQty}
                onChange={(e) => setAddStockQty(e.target.value)}
                className="erp-input w-full text-xs mt-1"
              />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)]">Identification Method</label>
              <div className="grid grid-cols-2 gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setAddStockMethod('AUTO_INTERNAL_ID')}
                  className={`p-2 rounded-xl border text-left text-xs ${
                    addStockMethod === 'AUTO_INTERNAL_ID'
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                  }`}
                >
                  <div className="font-semibold">Auto Internal ID</div>
                  <div className="text-[10px] opacity-80">e.g. {(addStockSku.brand || 'VIVO').toUpperCase().slice(0, 8)}-0001</div>
                </button>
                <button
                  type="button"
                  onClick={() => setAddStockMethod('MANUAL_IMEI')}
                  className={`p-2 rounded-xl border text-left text-xs ${
                    addStockMethod === 'MANUAL_IMEI'
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                  }`}
                >
                  <div className="font-semibold">Manual IMEI Entry</div>
                  <div className="text-[10px] opacity-80">Enter actual IMEIs</div>
                </button>
              </div>
            </div>
            {addStockMethod === 'MANUAL_IMEI' && (
              <div>
                <label className="text-[11px] text-[var(--text-muted)]">
                  Enter {addStockQty || 0} IMEI(s) (one per line or comma-separated) *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Enter IMEIs..."
                  value={addStockImeisText}
                  onChange={(e) => setAddStockImeisText(e.target.value)}
                  className="erp-input w-full text-xs font-mono mt-1"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAddStockSku(null)} className="erp-btn-ghost text-xs">
                Cancel
              </button>
              <button type="submit" disabled={addingStock} className="erp-btn-primary text-xs">
                {addingStock ? 'Adding...' : 'Confirm & Add Stock'}
              </button>
            </div>
          </form>
        </div>
      )}
    </Layout>
  );
}
