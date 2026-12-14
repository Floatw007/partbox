import React, { useState } from 'react';
import {
  Search,
  Plus,
  Camera,
  Download,
  MapPin,
  ExternalLink,
  Edit2,
  Trash2,
  AlertTriangle,
  Package,
  Layers,
  Minus,
  RotateCcw,
} from 'lucide-react';
import LocationCombobox from './LocationCombobox';
import { apiFetch, downloadFile } from '../api';

export default function InventoryView({
  components = [],
  stats = {},
  categoryCounts = {},
  categories = {},
  locations = [],
  filters,
  setFilters,
  loading,
  onRefresh,
  onOpenAddModal,
  onOpenEditModal,
  onGoVision,
}) {
  const [editingLocId, setEditingLocId] = useState(null);
  const [locDraft, setLocDraft] = useState('');
  const [customDeltaComp, setCustomDeltaComp] = useState(null);
  const [customDeltaVal, setCustomDeltaVal] = useState('-5');

  const l1List = Object.keys(categories);
  const activeL2List = filters.category_l1 ? categories[filters.category_l1] || [] : [];

  const handleQuickStock = async (comp, delta, reason = '日常快捷增减') => {
    try {
      await apiFetch(`/api/components/${comp.id}/stock`, {
        method: 'PATCH',
        body: JSON.stringify({ delta, reason }),
      });
      onRefresh();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSaveInlineLocation = async (compId, newLocName) => {
    try {
      await apiFetch(`/api/components/${compId}/location`, {
        method: 'PATCH',
        body: JSON.stringify({ location_name: newLocName }),
      });
      setEditingLocId(null);
      onRefresh();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDelete = async (comp) => {
    if (!window.confirm(`确定删除元器件「${comp.name}」吗？`)) return;
    try {
      await apiFetch(`/api/components/${comp.id}`, { method: 'DELETE' });
      onRefresh();
    } catch (err) {
      alert(err.message);
    }
  };

  const resetFilters = () => {
    setFilters({
      q: '',
      category_l1: '',
      category_l2: '',
      location: '',
      source: '',
      low_stock: false,
      sort_by: 'updated_at',
    });
  };

  const hasActiveFilter =
    filters.q ||
    filters.category_l1 ||
    filters.category_l2 ||
    filters.location ||
    filters.source ||
    filters.low_stock;

  return (
    <div className="space-y-5">
      {/* 顶部统计与快捷过滤卡片 */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={resetFilters}
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition hover:border-indigo-300"
        >
          <div>
            <p className="text-xs font-medium text-slate-500">收录元器件种类</p>
            <p className="mt-1 text-2xl font-bold font-mono text-slate-900">
              {stats.total_types ?? 0}
            </p>
          </div>
          <div className="rounded-lg bg-indigo-50 p-2.5 text-indigo-600">
            <Layers className="w-5 h-5" />
          </div>
        </button>

        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div>
            <p className="text-xs font-medium text-slate-500">库存器件总数量</p>
            <p className="mt-1 text-2xl font-bold font-mono text-slate-900">
              {stats.total_pcs ?? 0}
            </p>
          </div>
          <div className="rounded-lg bg-emerald-50 p-2.5 text-emerald-600">
            <Package className="w-5 h-5" />
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            setFilters((f) => ({
              ...f,
              location: f.location === '__unassigned__' ? '' : '__unassigned__',
            }))
          }
          className={`flex items-center justify-between rounded-xl border p-4 text-left shadow-2xs transition ${
            filters.location === '__unassigned__'
              ? 'border-indigo-500 bg-indigo-50/40'
              : 'border-slate-200 bg-white hover:border-indigo-300'
          }`}
        >
          <div>
            <p className="text-xs font-medium text-slate-500">库位标签 / 待归位</p>
            <p className="mt-1 text-2xl font-bold font-mono text-slate-900">
              {stats.location_count ?? 0}
              <span className="ml-1.5 text-xs font-normal text-slate-500">
                ({stats.unassigned_count ?? 0} 未归位)
              </span>
            </p>
          </div>
          <div className="rounded-lg bg-sky-50 p-2.5 text-sky-600">
            <MapPin className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilters((f) => ({ ...f, low_stock: !f.low_stock }))}
          className={`flex items-center justify-between rounded-xl border p-4 text-left shadow-2xs transition ${
            filters.low_stock
              ? 'border-amber-500 bg-amber-50/60'
              : 'border-slate-200 bg-white hover:border-amber-300'
          }`}
        >
          <div>
            <p className="text-xs font-medium text-slate-500">低库存补货预警</p>
            <p
              className={`mt-1 text-2xl font-bold font-mono ${
                (stats.low_stock_count || 0) > 0 ? 'text-amber-600' : 'text-slate-900'
              }`}
            >
              {stats.low_stock_count ?? 0}
            </p>
          </div>
          <div className="rounded-lg bg-amber-50 p-2.5 text-amber-600">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* 主体两栏布局：左侧 9大分类树 + 右侧 搜索与数据列表 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 左侧 9 大分类导航 */}
        <aside className="lg:col-span-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
            <div className="mb-2 flex items-center justify-between px-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                元器件 9 大分类
              </span>
              {filters.category_l1 && (
                <button
                  onClick={() =>
                    setFilters((f) => ({ ...f, category_l1: '', category_l2: '' }))
                  }
                  className="text-xs text-indigo-600 hover:underline"
                >
                  全部
                </button>
              )}
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
              <button
                type="button"
                onClick={() =>
                  setFilters((f) => ({ ...f, category_l1: '', category_l2: '' }))
                }
                className={`flex shrink-0 items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                  !filters.category_l1
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>全部元器件</span>
                <span
                  className={`ml-2 rounded-full px-1.5 py-0.5 font-mono text-[11px] ${
                    !filters.category_l1
                      ? 'bg-indigo-500 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {stats.total_types ?? 0}
                </span>
              </button>

              {l1List.map((cat1) => {
                const active = filters.category_l1 === cat1;
                const count = categoryCounts[cat1] || 0;
                return (
                  <div key={cat1} className="shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setFilters((f) => ({
                          ...f,
                          category_l1: active ? '' : cat1,
                          category_l2: '',
                        }))
                      }
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                        active
                          ? 'bg-indigo-50 text-indigo-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate">{cat1}</span>
                      <span
                        className={`ml-2 rounded-full px-1.5 py-0.5 font-mono text-[11px] ${
                          active
                            ? 'bg-indigo-100 text-indigo-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {count}
                      </span>
                    </button>

                    {/* 展开二级子类 */}
                    {active && activeL2List.length > 0 && (
                      <div className="mt-1 ml-3 hidden space-y-0.5 border-l-2 border-indigo-100 pl-2.5 lg:block">
                        {activeL2List.map((cat2) => (
                          <button
                            key={cat2}
                            type="button"
                            onClick={() =>
                              setFilters((f) => ({
                                ...f,
                                category_l2: f.category_l2 === cat2 ? '' : cat2,
                              }))
                            }
                            className={`block w-full rounded-md px-2.5 py-1 text-left text-xs transition ${
                              filters.category_l2 === cat2
                                ? 'bg-indigo-600 font-medium text-white'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {cat2}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 移动端二级分类横排 */}
            {filters.category_l1 && activeL2List.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2 lg:hidden">
                {activeL2List.map((cat2) => (
                  <button
                    key={cat2}
                    type="button"
                    onClick={() =>
                      setFilters((f) => ({
                        ...f,
                        category_l2: f.category_l2 === cat2 ? '' : cat2,
                      }))
                    }
                    className={`rounded-full px-2.5 py-1 text-xs ${
                      filters.category_l2 === cat2
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {cat2}
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* 右侧 主操作栏 + 列表 */}
        <section className="space-y-4 lg:col-span-9">
          {/* 搜索与操作工具栏 */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-3">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={filters.q}
                  onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
                  placeholder="多词组合秒搜：如 0603 10k / STM32 LQFP / C8734 / A盒..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-4 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onGoVision}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
                >
                  <Camera className="w-4 h-4" />
                  <span>截图自动入库</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>手动入库</span>
                </button>
              </div>
            </div>

            {/* 二级筛选条：按库位、来源、排序、导出 */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filters.location}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, location: e.target.value }))
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-700 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">全部库位</option>
                  <option value="__unassigned__">⚠️ 未分配库位</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={String(loc.id)}>
                      📍 {loc.name} ({loc.component_count})
                    </option>
                  ))}
                </select>

                <select
                  value={filters.source}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, source: e.target.value }))
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-700 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">全部来源</option>
                  <option value="立创商城">立创商城</option>
                  <option value="淘宝">淘宝</option>
                  <option value="天猫">天猫</option>
                  <option value="华强北/其他">华强北/其他</option>
                </select>

                <select
                  value={filters.sort_by}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, sort_by: e.target.value }))
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-700 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="updated_at">最近更新优先</option>
                  <option value="quantity_asc">库存从少到多</option>
                  <option value="quantity_desc">库存从多到少</option>
                  <option value="name">按型号字母排序</option>
                </select>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-indigo-600 hover:bg-indigo-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    重置筛选
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadFile('/api/components/export/csv', 'partbox_inventory.csv')
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-600 hover:bg-slate-50"
                  title="导出为 Excel 可直接打开的 CSV 表格"
                >
                  <Download className="w-3.5 h-3.5" />
                  导出 CSV
                </button>
              </div>
            </div>
          </div>

          {/* 列表展示区 */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
            {loading ? (
              <div className="py-16 text-center text-sm text-slate-400">
                正在加载元器件库存...
              </div>
            ) : components.length === 0 ? (
              <div className="py-16 px-4 text-center">
                <Package className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 text-sm font-medium text-slate-700">
                  {hasActiveFilter ? '没有找到匹配的元器件' : '你的元器件库还是空的'}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  支持直接粘贴立创商城或淘宝购买清单截图一键入库，也可以手动录入散件
                </p>
                {!hasActiveFilter && (
                  <div className="mt-4 flex justify-center gap-3">
                    <button
                      onClick={onGoVision}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <Camera className="w-4 h-4" />
                      上传购买清单截图入库
                    </button>
                    <button
                      onClick={onOpenAddModal}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="w-4 h-4" />
                      手动添加第一个器件
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                      <th className="py-3 pl-4 pr-3">型号 / 参数</th>
                      <th className="px-3 py-3">分类 / 封装</th>
                      <th className="px-3 py-3">存放库位 (点击即改)</th>
                      <th className="px-3 py-3">来源 / C编号</th>
                      <th className="px-3 py-3 text-center">当前库存</th>
                      <th className="py-3 pl-3 pr-4 text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {components.map((comp) => {
                      const isLow =
                        comp.min_stock > 0 && comp.quantity <= comp.min_stock;
                      return (
                        <tr
                          key={comp.id}
                          className="group transition hover:bg-slate-50/80"
                        >
                          {/* 型号与参数 */}
                          <td className="py-3 pl-4 pr-3 align-middle">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-slate-900">
                                {comp.name}
                              </span>
                              {isLow && (
                                <span
                                  title={`低于预警值 (${comp.min_stock})`}
                                  className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700"
                                >
                                  缺货预警
                                </span>
                              )}
                            </div>
                            {comp.specs && (
                              <p className="mt-0.5 text-xs text-slate-500">
                                {comp.specs}
                              </p>
                            )}
                            {comp.remark && (
                              <p className="mt-0.5 text-[11px] text-slate-400">
                                备注: {comp.remark}
                              </p>
                            )}
                          </td>

                          {/* 分类与独立封装 */}
                          <td className="px-3 py-3 align-middle">
                            <div className="text-xs text-slate-600">
                              {comp.category_l2 || comp.category_l1}
                            </div>
                            {comp.package && (
                              <span className="mt-1 inline-block rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                                {comp.package}
                              </span>
                            )}
                          </td>

                          {/* 自由标签库位：点击直接修改或新建 */}
                          <td className="px-3 py-3 align-middle min-w-[170px]">
                            {editingLocId === comp.id ? (
                              <div className="flex items-center gap-1">
                                <div className="w-40">
                                  <LocationCombobox
                                    compact
                                    value={locDraft}
                                    onChange={setLocDraft}
                                    locations={locations}
                                    placeholder="输入或选择库位"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveInlineLocation(comp.id, locDraft)
                                  }
                                  className="rounded bg-indigo-600 px-2 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                                >
                                  确定
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingLocId(null)}
                                  className="rounded px-1.5 py-1 text-xs text-slate-400 hover:text-slate-600"
                                >
                                  取消
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLocId(comp.id);
                                  setLocDraft(comp.location_name || '');
                                }}
                                title="点击随时切换或输入新库位名称"
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                                  comp.location_name
                                    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    : 'border border-dashed border-slate-300 text-slate-400 hover:border-indigo-400 hover:text-indigo-600'
                                }`}
                              >
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span>{comp.location_name || '点击设库位'}</span>
                              </button>
                            )}
                          </td>

                          {/* 来源与立创C编号一键跳转 */}
                          <td className="px-3 py-3 align-middle text-xs">
                            <span className="text-slate-600">{comp.source}</span>
                            {comp.lcsc_code && (
                              <div className="mt-0.5">
                                <a
                                  href={
                                    comp.purchase_url ||
                                    `https://item.szlcsc.com/${comp.lcsc_code}.html`
                                  }
                                  target="_blank"
                                  rel="noreferrer"
                                  title="打开立创商城查看 Datasheet 数据手册与引号定义"
                                  className="inline-flex items-center gap-0.5 font-mono text-xs font-semibold text-indigo-600 hover:underline"
                                >
                                  {comp.lcsc_code}
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            )}
                            {!comp.lcsc_code && comp.purchase_url && (
                              <div className="mt-0.5">
                                <a
                                  href={comp.purchase_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-0.5 text-xs text-indigo-600 hover:underline"
                                >
                                  商品链接 <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            )}
                          </td>

                          {/* 库存快捷加减 */}
                          <td className="px-3 py-3 align-middle">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickStock(comp, -1, '日常领用 -1')
                                }
                                className="rounded-md border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                                title="领用扣减 1 个"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCustomDeltaComp(comp);
                                  setCustomDeltaVal('-5');
                                }}
                                title="点击批量扣减或补货"
                                className={`min-w-[44px] rounded-md px-2 py-0.5 text-center font-mono text-sm font-bold ${
                                  isLow
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'text-slate-800 hover:bg-slate-100'
                                }`}
                              >
                                {comp.quantity}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickStock(comp, 1, '日常补货 +1')
                                }
                                className="rounded-md border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                                title="增加 1 个"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </td>

                          {/* 编辑与删除 */}
                          <td className="py-3 pl-3 pr-4 align-middle text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onOpenEditModal(comp)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                                title="编辑详情 / 查看流水"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(comp)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                title="删除"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 批量增减库存小弹窗 */}
      {customDeltaComp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-xs rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-sm font-bold text-slate-800">
              调整库存：{customDeltaComp.name}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              当前库存：<span className="font-mono font-bold">{customDeltaComp.quantity}</span>（负数扣减，正数增加）
            </p>
            <input
              type="number"
              value={customDeltaVal}
              onChange={(e) => setCustomDeltaVal(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none"
              autoFocus
            />
            <div className="mt-2 flex gap-1.5 text-xs">
              {[-10, -5, +10, +50, +100].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCustomDeltaVal(String(n))}
                  className="rounded bg-slate-100 px-2 py-1 font-mono text-slate-700 hover:bg-slate-200"
                >
                  {n > 0 ? `+${n}` : n}
                </button>
              ))}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCustomDeltaComp(null)}
                className="rounded-lg px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
              >
                取消
              </button>
              <button
                type="button"
                onClick={async () => {
                  const d = parseInt(customDeltaVal, 10);
                  if (!d) return;
                  await handleQuickStock(
                    customDeltaComp,
                    d,
                    d > 0 ? `手动补货 +${d}` : `焊板领用 ${d}`
                  );
                  setCustomDeltaComp(null);
                }}
                className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                确认调整
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
