import React, { useState, useEffect, useCallback } from 'react';
import {
  Cpu,
  Layers,
  Camera,
  MapPin,
  Settings,
  LogOut,
  ShieldAlert,
} from 'lucide-react';
import { apiFetch, getToken, setToken } from './api';
import LoginView from './components/LoginView';
import InventoryView from './components/InventoryView';
import VisionImportView from './components/VisionImportView';
import LocationsManagerView from './components/LocationsManagerView';
import SettingsView from './components/SettingsView';
import ComponentModal from './components/ComponentModal';
import MobileCaptureView from './components/MobileCaptureView';

export default function App() {
  // 检查是否为手机扫码配对拍照模式 (?pair=xxx)
  const pairToken = new URLSearchParams(window.location.search).get('pair');
  if (pairToken) {
    return <MobileCaptureView pairToken={pairToken} />;
  }

  return <MainAdminApp />;
}

function MainAdminApp() {
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isDefaultPwd, setIsDefaultPwd] = useState(false);

  const [activePage, setActivePage] = useState('inventory');
  const [toast, setToast] = useState('');

  const [meta, setMeta] = useState({
    categories: {},
    common_packages: [],
    sources: [],
  });

  const [components, setComponents] = useState([]);
  const [stats, setStats] = useState({});
  const [categoryCounts, setCategoryCounts] = useState({});
  const [locations, setLocations] = useState([]);
  const [unassignedInfo, setUnassignedInfo] = useState({
    component_count: 0,
    total_quantity: 0,
  });
  const [loadingInventory, setLoadingInventory] = useState(false);

  const [filters, setFilters] = useState({
    q: '',
    category_l1: '',
    category_l2: '',
    location: '',
    source: '',
    low_stock: false,
    sort_by: 'updated_at',
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingComp, setEditingComp] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3600);
  };

  useEffect(() => {
    const onUnauth = () => setAuthed(false);
    window.addEventListener('partbox:unauthorized', onUnauth);
    return () => window.removeEventListener('partbox:unauthorized', onUnauth);
  }, []);

  useEffect(() => {
    apiFetch('/api/meta')
      .then((res) => setMeta(res))
      .catch(() => {});

    if (!getToken()) {
      setCheckingAuth(false);
      return;
    }
    apiFetch('/api/auth/me')
      .then((res) => {
        setAuthed(true);
        setIsDefaultPwd(Boolean(res.is_default_password));
      })
      .catch(() => setAuthed(false))
      .finally(() => setCheckingAuth(false));
  }, []);

  const fetchLocations = useCallback(async () => {
    if (!authed) return;
    try {
      const res = await apiFetch('/api/locations');
      setLocations(res.items || []);
      if (res.unassigned) setUnassignedInfo(res.unassigned);
    } catch {
      // ignore
    }
  }, [authed]);

  const fetchComponents = useCallback(async () => {
    if (!authed) return;
    setLoadingInventory(true);
    try {
      const params = new URLSearchParams();
      if (filters.q) params.set('q', filters.q);
      if (filters.category_l1) params.set('category_l1', filters.category_l1);
      if (filters.category_l2) params.set('category_l2', filters.category_l2);
      if (filters.location) params.set('location', filters.location);
      if (filters.source) params.set('source', filters.source);
      if (filters.low_stock) params.set('low_stock', 'true');
      if (filters.sort_by) params.set('sort_by', filters.sort_by);

      const res = await apiFetch(`/api/components?${params.toString()}`);
      setComponents(res.items || []);
      setStats(res.stats || {});
      setCategoryCounts(res.category_counts || {});
    } catch {
      // ignore
    } finally {
      setLoadingInventory(false);
    }
  }, [authed, filters]);

  const refreshAll = useCallback(() => {
    fetchLocations();
    fetchComponents();
  }, [fetchLocations, fetchComponents]);

  useEffect(() => {
    if (authed) {
      fetchLocations();
    }
  }, [authed, fetchLocations]);

  useEffect(() => {
    if (authed) {
      const timer = setTimeout(() => {
        fetchComponents();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [authed, fetchComponents]);

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-400">
        正在连接 PartBox 服务...
      </div>
    );
  }

  if (!authed) {
    return (
      <LoginView
        onLoginSuccess={(defaultPwd) => {
          setAuthed(true);
          setIsDefaultPwd(Boolean(defaultPwd));
        }}
      />
    );
  }

  const navItems = [
    { id: 'inventory', label: '元器件库存', icon: Layers },
    { id: 'vision', label: '拍照/截图入库', icon: Camera },
    { id: 'locations', label: '库位标签管理', icon: MapPin },
    { id: 'settings', label: '系统设置', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div
            onClick={() => setActivePage('inventory')}
            className="flex cursor-pointer items-center gap-2.5"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-slate-900">
                PartBox
              </span>
              <span className="ml-2 hidden rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500 sm:inline-block">
                嵌入式元器件管家
              </span>
            </div>
          </div>

          <nav className="flex items-center gap-1 sm:gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActivePage(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition sm:px-3.5 ${
                    active
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}

            <div className="mx-1 h-4 w-px bg-slate-200" />
            <button
              type="button"
              onClick={() => {
                setToken('');
                setAuthed(false);
              }}
              title="退出登录"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </nav>
        </div>
      </header>

      {isDefaultPwd && activePage !== 'settings' && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2">
          <div className="mx-auto flex max-w-7xl items-center justify-between text-xs text-amber-800">
            <span className="flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
              当前仍在使用初始默认密码，建议在「系统设置」中修改为您个人的安全密码。
            </span>
            <button
              type="button"
              onClick={() => setActivePage('settings')}
              className="ml-3 shrink-0 font-semibold underline hover:text-amber-950"
            >
              前往修改
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {activePage === 'inventory' && (
          <InventoryView
            components={components}
            stats={stats}
            categoryCounts={categoryCounts}
            categories={meta.categories}
            locations={locations}
            filters={filters}
            setFilters={setFilters}
            loading={loadingInventory}
            onRefresh={refreshAll}
            onOpenAddModal={() => {
              setEditingComp(null);
              setModalOpen(true);
            }}
            onOpenEditModal={(comp) => {
              setEditingComp(comp);
              setModalOpen(true);
            }}
            onGoVision={() => setActivePage('vision')}
          />
        )}

        {activePage === 'vision' && (
          <VisionImportView
            categories={meta.categories}
            locations={locations}
            onGoSettings={() => setActivePage('settings')}
            onBackInventory={() => setActivePage('inventory')}
            onImported={(res) => {
              refreshAll();
              setActivePage('inventory');
              showToast(
                `入库完成！新增 ${res.created_count} 种器件，合并累加 ${res.merged_count} 种已有器件`
              );
            }}
          />
        )}

        {activePage === 'locations' && (
          <LocationsManagerView
            locations={locations}
            unassigned={unassignedInfo}
            onRefresh={refreshAll}
            onFilterByLocation={(locIdStr) => {
              setFilters((f) => ({
                ...f,
                location: locIdStr,
                category_l1: '',
                category_l2: '',
              }));
              setActivePage('inventory');
            }}
          />
        )}

        {activePage === 'settings' && (
          <SettingsView onPasswordUpdated={() => setIsDefaultPwd(false)} />
        )}
      </main>

      <ComponentModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          refreshAll();
          showToast(editingComp ? '元器件信息已更新' : '新元器件已入库');
        }}
        initialData={editingComp}
        categories={meta.categories}
        commonPackages={meta.common_packages}
        sources={meta.sources}
        locations={locations}
      />
    </div>
  );
}
