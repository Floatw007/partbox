import React, { useState, useEffect } from 'react';
import { X, Save, History, ExternalLink } from 'lucide-react';
import LocationCombobox from './LocationCombobox';
import { apiFetch } from '../api';

export default function ComponentModal({
  open,
  onClose,
  onSaved,
  initialData = null,
  categories = {},
  commonPackages = [],
  sources = [],
  locations = [],
}) {
  const l1List = Object.keys(categories);
  const defaultL1 = l1List[0] || '阻容感（无源器件）';

  const [tab, setTab] = useState('form'); // 'form' | 'logs'
  const [logs, setLogs] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    name: '',
    category_l1: defaultL1,
    category_l2: categories[defaultL1]?.[0] || '',
    package: '',
    specs: '',
    quantity: 10,
    min_stock: 0,
    location_name: '',
    source: '立创商城',
    lcsc_code: '',
    purchase_url: '',
    last_price: '',
    remark: '',
  });

  useEffect(() => {
    if (!open) return;
    setTab('form');
    setError('');
    if (initialData) {
      setForm({
        name: initialData.name || '',
        category_l1: initialData.category_l1 || defaultL1,
        category_l2: initialData.category_l2 || '',
        package: initialData.package || '',
        specs: initialData.specs || '',
        quantity: initialData.quantity ?? 0,
        min_stock: initialData.min_stock ?? 0,
        location_name: initialData.location_name || '',
        source: initialData.source || '立创商城',
        lcsc_code: initialData.lcsc_code || '',
        purchase_url: initialData.purchase_url || '',
        last_price: initialData.last_price ?? '',
        remark: initialData.remark || '',
      });
    } else {
      setForm({
        name: '',
        category_l1: defaultL1,
        category_l2: categories[defaultL1]?.[0] || '',
        package: '',
        specs: '',
        quantity: 10,
        min_stock: 0,
        location_name: '',
        source: '立创商城',
        lcsc_code: '',
        purchase_url: '',
        last_price: '',
        remark: '',
      });
    }
  }, [open, initialData]);

  useEffect(() => {
    if (open && tab === 'logs' && initialData?.id) {
      apiFetch(`/api/components/${initialData.id}/logs`)
        .then((res) => setLogs(res.items || []))
        .catch(() => setLogs([]));
    }
  }, [open, tab, initialData]);

  if (!open) return null;

  const currentL2List = categories[form.category_l1] || [];

  const handleL1Change = (newL1) => {
    const nextL2 = categories[newL1]?.[0] || '';
    setForm((f) => ({ ...f, category_l1: newL1, category_l2: nextL2 }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('请输入元器件型号或名称');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...form,
        quantity: Number(form.quantity) || 0,
        min_stock: Number(form.min_stock) || 0,
        last_price:
          form.last_price !== '' && form.last_price !== null
            ? Number(form.last_price)
            : null,
      };
      if (initialData?.id) {
        await apiFetch(`/api/components/${initialData.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/components', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-bold text-slate-800">
              {initialData ? '编辑元器件信息' : '手动新增元器件'}
            </h2>
            {initialData && (
              <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setTab('form')}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    tab === 'form' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  基本属性
                </button>
                <button
                  type="button"
                  onClick={() => setTab('logs')}
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                    tab === 'logs' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  库存流水
                </button>
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {tab === 'logs' ? (
          <div className="flex-1 overflow-y-auto p-6">
            {logs.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">暂无库存变动流水</div>
            ) : (
              <div className="space-y-2.5">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-2.5 text-sm"
                  >
                    <div>
                      <span className="font-medium text-slate-700">{log.reason}</span>
                      <p className="text-xs text-slate-400">
                        {log.created_at?.replace('T', ' ').slice(0, 19)}
                      </p>
                    </div>
                    <div className="text-right font-mono">
                      <span
                        className={`font-bold ${
                          log.delta > 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {log.delta > 0 ? `+${log.delta}` : log.delta}
                      </span>
                      <p className="text-xs text-slate-500">结余: {log.after_quantity}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}

            {/* 型号与参数 */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  型号 / 元器件名称 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="如: STM32F103C8T6 或 10kΩ 贴片电阻"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  核心参数摘要
                </label>
                <input
                  type="text"
                  value={form.specs}
                  onChange={(e) => setForm({ ...form, specs: e.target.value })}
                  placeholder="如: ±1% 1/10W / 50V X7R / 3.3V 1A LDO"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            {/* 一级 & 二级分类 */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  一级分类
                </label>
                <select
                  value={form.category_l1}
                  onChange={(e) => handleL1Change(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  {l1List.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  二级分类
                </label>
                <select
                  value={form.category_l2}
                  onChange={(e) => setForm({ ...form, category_l2: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  {currentL2List.map((c2) => (
                    <option key={c2} value={c2}>
                      {c2}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 封装规格 + 快捷点选胶囊 */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                封装 / 规格（独立于分类，方便按封装检索）
              </label>
              <input
                type="text"
                value={form.package}
                onChange={(e) => setForm({ ...form, package: e.target.value })}
                placeholder="如: 0603, SOT-23-5, LQFP-48, 模块"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {commonPackages.slice(0, 14).map((pkg) => (
                  <button
                    key={pkg}
                    type="button"
                    onClick={() => setForm({ ...form, package: pkg })}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-mono transition ${
                      form.package === pkg
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {pkg}
                  </button>
                ))}
              </div>
            </div>

            {/* 数量、预警阈值、自由库位标签 */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  当前库存数量
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  低库存预警值
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.min_stock}
                  onChange={(e) => setForm({ ...form, min_stock: e.target.value })}
                  title="设为 0 表示不开启低库存提醒"
                  placeholder="0为不预警"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  存放库位（自由输入新库位或点选已有）
                </label>
                <LocationCombobox
                  value={form.location_name}
                  onChange={(val) => setForm({ ...form, location_name: val })}
                  locations={locations}
                />
              </div>
            </div>

            {/* 采购渠道、立创C编号、单价 */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  采购渠道
                </label>
                <select
                  value={form.source}
                  onChange={(e) => setForm({ ...form, source: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  {(sources.length ? sources : ['立创商城', '淘宝', '其他']).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>立创商城 C 编号</span>
                  {form.lcsc_code && (
                    <a
                      href={`https://item.szlcsc.com/${form.lcsc_code.trim().toUpperCase()}.html`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-indigo-600 hover:underline"
                    >
                      查看立创页 <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </label>
                <input
                  type="text"
                  value={form.lcsc_code}
                  onChange={(e) =>
                    setForm({ ...form, lcsc_code: e.target.value.toUpperCase() })
                  }
                  placeholder="如: C8734"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  参考单价 (¥)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={form.last_price}
                  onChange={(e) => setForm({ ...form, last_price: e.target.value })}
                  placeholder="选填，如 0.85"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            {/* 复购链接 & 备注 */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  淘宝商品 / Datasheet 链接
                </label>
                <input
                  type="text"
                  value={form.purchase_url}
                  onChange={(e) => setForm({ ...form, purchase_url: e.target.value })}
                  placeholder="留空且填了C编号时自动生成立创链接"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  备注说明
                </label>
                <input
                  type="text"
                  value={form.remark}
                  onChange={(e) => setForm({ ...form, remark: e.target.value })}
                  placeholder="如: 电机驱动板项目备料 / 无铅"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? '保存中...' : '保存入库'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
