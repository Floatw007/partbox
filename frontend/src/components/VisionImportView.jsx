import React, { useState, useEffect, useRef } from 'react';
import {
  Upload,
  Sparkles,
  CheckCircle2,
  Trash2,
  GitMerge,
  PlusCircle,
  ArrowLeft,
  Settings,
  FileImage,
  Loader2,
  Smartphone,
  Camera,
  QrCode,
  X,
  RefreshCw,
} from 'lucide-react';
import QRCode from 'qrcode';
import LocationCombobox from './LocationCombobox';
import { apiFetch } from '../api';
import { compressImageFile } from '../utils/imageCompress';

export default function VisionImportView({
  categories = {},
  locations = [],
  onImported,
  onGoSettings,
  onBackInventory,
}) {
  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [rows, setRows] = useState([]);
  const [batchLocation, setBatchLocation] = useState('');

  // 手机扫码实时同步状态
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [pairToken, setPairToken] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [pairUrl, setPairUrl] = useState('');
  const [pairStatus, setPairStatus] = useState('waiting'); // waiting | phone_connected | parsing | done | error
  const [phonePreviews, setPhonePreviews] = useState([]);
  const [pairError, setPairError] = useState('');
  const lastBatchSeqRef = useRef(0);

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  const l1List = Object.keys(categories);

  // 支持全局 Ctrl+V 直接粘贴订单截图
  useEffect(() => {
    function handlePaste(e) {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles = [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) pastedFiles.push(f);
        }
      }
      if (pastedFiles.length > 0) {
        addFiles(pastedFiles);
      }
    }
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [files]);

  const decorateRows = (items) =>
    (items || []).map((it, i) => ({
      _key: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${i}`,
      checked: true,
      useMerge: Boolean(it.merge_target_id),
      ...it,
    }));

  // 开启手机扫码配对弹窗
  const openPhoneQrModal = async () => {
    setError('');
    setPairError('');
    setPhonePreviews([]);
    setPairStatus('waiting');
    lastBatchSeqRef.current = 0;
    setQrModalOpen(true);
    try {
      const res = await apiFetch('/api/vision/pair/create', { method: 'POST' });
      setPairToken(res.token);
      const targetUrl = `${window.location.origin}/?pair=${encodeURIComponent(
        res.token
      )}`;
      setPairUrl(targetUrl);
      const dataUrl = await QRCode.toDataURL(targetUrl, {
        width: 260,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      setQrDataUrl(dataUrl);
    } catch (err) {
      setPairError(err.message || '创建配对二维码失败');
    }
  };

  // 轮询手机端拍照与解析进度
  useEffect(() => {
    if (!qrModalOpen || !pairToken) return;
    let cancelled = false;

    const timer = setInterval(async () => {
      try {
        const res = await apiFetch(
          `/api/vision/pair/${encodeURIComponent(pairToken)}/status`
        );
        if (cancelled) return;
        setPairStatus(res.status);
        if (res.image_previews?.length) {
          setPhonePreviews(res.image_previews);
        }
        if (res.status === 'error' && res.error) {
          setPairError(res.error);
        }
        if (
          res.status === 'done' &&
          res.batch_seq > lastBatchSeqRef.current
        ) {
          lastBatchSeqRef.current = res.batch_seq;
          const incomingRows = decorateRows(res.items || []);
          setRows((prev) => [...incomingRows, ...prev]);
          // 自动关闭扫码框并滚动到核对表格（保留手机传来的缩略图展示）
          if (res.image_previews?.length) {
            setPreviews(
              res.image_previews.map((url, idx) => ({
                name: `手机实拍_${idx + 1}.jpg`,
                url,
              }))
            );
          }
          setTimeout(() => {
            setQrModalOpen(false);
          }, 900);
        }
      } catch {
        // ignore transient network blip
      }
    }, 1500);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [qrModalOpen, pairToken]);

  const addFiles = async (incoming) => {
    const valid = Array.from(incoming || []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (!valid.length) return;
    const compressedList = [];
    for (const raw of valid.slice(0, 5)) {
      compressedList.push(await compressImageFile(raw));
    }
    const next = [...files, ...compressedList].slice(0, 5);
    setFiles(next);
    setPreviews(
      next.map((f) => ({ name: f.name, url: URL.createObjectURL(f) }))
    );
    setError('');
  };

  const removeFile = (idx) => {
    const next = files.filter((_, i) => i !== idx);
    setFiles(next);
    setPreviews(
      next.map((f) => ({ name: f.name, url: URL.createObjectURL(f) }))
    );
  };

  const handleParseImages = async () => {
    if (!files.length) {
      setError('请先选择照片、手机扫码拍照，或按 Ctrl+V 粘贴购买清单截图');
      return;
    }
    setParsing(true);
    setError('');
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f));
      const res = await apiFetch('/api/vision/parse', {
        method: 'POST',
        body: fd,
      });
      const parsedRows = decorateRows(res.items);
      if (parsedRows.length === 0) {
        setError('未在照片中识别到有效的元器件条目，请确认照片字迹清晰度');
      } else {
        setRows(parsedRows);
      }
    } catch (err) {
      setError(err.message || '解析失败');
    } finally {
      setParsing(false);
    }
  };

  const handleLoadDemo = async () => {
    setParsing(true);
    setError('');
    try {
      const res = await apiFetch('/api/vision/demo-sample');
      setRows(decorateRows(res.items));
    } catch (err) {
      setError(err.message || '加载示例失败');
    } finally {
      setParsing(false);
    }
  };

  const updateRow = (idx, patch) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        const updated = { ...r, ...patch };
        if (patch.category_l1 && patch.category_l1 !== r.category_l1) {
          updated.category_l2 = categories[patch.category_l1]?.[0] || '';
        }
        return updated;
      })
    );
  };

  const applyBatchLocation = (onlyEmpty = true) => {
    if (!batchLocation.trim()) return;
    setRows((prev) =>
      prev.map((r) => {
        if (onlyEmpty && r.location_name?.trim()) return r;
        return { ...r, location_name: batchLocation.trim() };
      })
    );
  };

  const handleCommitImport = async () => {
    const selected = rows.filter((r) => r.checked && r.name.trim());
    if (!selected.length) {
      setError('请至少勾选一行有效元器件');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const payloadItems = selected.map((r) => ({
        merge_target_id: r.useMerge ? r.merge_target_id : null,
        name: r.name.trim(),
        category_l1: r.category_l1,
        category_l2: r.category_l2,
        package: r.package || '',
        specs: r.specs || '',
        quantity: Number(r.quantity) || 1,
        min_stock: 0,
        location_name: r.location_name || '',
        source: r.source || '立创商城',
        lcsc_code: r.lcsc_code || '',
        purchase_url: '',
        last_price:
          r.last_price !== '' &&
          r.last_price !== null &&
          r.last_price !== undefined
            ? Number(r.last_price)
            : null,
        remark: r.remark || '',
      }));

      const res = await apiFetch('/api/components/batch-import', {
        method: 'POST',
        body: JSON.stringify({ items: payloadItems }),
      });
      onImported(res);
    } catch (err) {
      setError(err.message || '入库失败');
    } finally {
      setSubmitting(false);
    }
  };

  const checkedCount = rows.filter((r) => r.checked).length;
  const mergeCount = rows.filter(
    (r) => r.checked && r.useMerge && r.merge_target_id
  ).length;

  return (
    <div className="space-y-5">
      {/* 顶部标题栏 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackInventory}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              拍照 / 截图 AI 自动入库
            </h2>
            <p className="text-xs text-slate-500">
              支持<b>手机扫码拍照实时同步</b>（拍立创发货单、多包静电袋贴纸合拍）及电脑粘贴淘宝/立创订单截图
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openPhoneQrModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-700"
          >
            <QrCode className="w-4 h-4" />
            <span>手机扫码拍照同步</span>
          </button>
          <button
            type="button"
            onClick={onGoSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <Settings className="w-3.5 h-3.5" />
            API 设置
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span>{error}</span>
          {error.includes('API Key') && (
            <button
              type="button"
              onClick={onGoSettings}
              className="ml-3 shrink-0 rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700"
            >
              去填 API Key
            </button>
          )}
        </div>
      )}

      {/* 上传、本机相机拍照与扫码联动区 */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          {/* 左侧：拖拽 / 选图 / Ctrl+V */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="md:col-span-8 cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30 flex flex-col items-center justify-center"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <Upload className="mx-auto h-8 w-8 text-indigo-500" />
            <p className="mt-2 text-sm font-semibold text-slate-800">
              点击选择订单截图、拖拽图片，或按{' '}
              <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs">
                Ctrl + V
              </kbd>{' '}
              直接粘贴
            </p>
            <p className="mt-1 text-xs text-slate-400">
              单次最多支持 5 张图片同时解析（自动高清压缩加速）
            </p>
          </div>

          {/* 右侧：手机扫码拍照同步 + 手机直接打开时的相机按钮 */}
          <div className="md:col-span-4 flex flex-col gap-2.5 justify-center">
            <button
              type="button"
              onClick={openPhoneQrModal}
              className="flex flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-900 transition hover:bg-emerald-100/80"
            >
              <div className="flex items-center gap-1.5 font-bold text-sm text-emerald-800">
                <Smartphone className="w-4 h-4 text-emerald-600" />
                <span>手机扫码拍照同步</span>
              </div>
              <span className="text-[11px] text-emerald-700 text-center">
                手机免密扫码拍发货单/元件袋，确认后自动传回此屏幕解析
              </span>
            </button>

            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Camera className="w-4 h-4 text-indigo-600" />
              <span>当前设备直接拉起相机拍照</span>
            </button>
          </div>
        </div>

        {/* 已选/已同步图片预览确认区 */}
        {previews.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
              <span className="font-medium text-slate-700">
                待解析 / 已同步照片预览 ({previews.length} 张)：
              </span>
              {files.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFiles([]);
                    setPreviews([]);
                  }}
                  className="text-rose-600 hover:underline"
                >
                  清空重选
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              {previews.map((p, idx) => (
                <div
                  key={idx}
                  className="relative group h-24 w-32 overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                >
                  <img
                    src={p.url}
                    alt={p.name}
                    className="h-full w-full object-cover"
                  />
                  {files.length > 0 && (
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      className="absolute right-1 top-1 rounded-md bg-slate-900/70 p-1 text-white opacity-90 hover:bg-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 操作按钮组 */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleLoadDemo}
            disabled={parsing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <FileImage className="w-4 h-4" />
            加载立创+淘宝混合订单示例
          </button>

          <button
            type="button"
            onClick={handleParseImages}
            disabled={parsing || files.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
          >
            {parsing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>AI 正在识别元器件参数与封装...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>确认照片并开始 AI 解析 ({files.length} 张)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 入库核对与防重合并工作台 */}
      {rows.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div>
              <h3 className="text-sm font-bold text-slate-800">
                入库核对清单（共识别 {rows.length} 项，已勾选 {checkedCount} 项）
              </h3>
              <p className="text-xs text-slate-500">
                {mergeCount > 0
                  ? `其中 ${mergeCount} 项在库内已有同款，已自动带出原库位并默认累加库存！`
                  : '入库前可微调分类、封装，并为新器件分配库位标签'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="w-52">
                <LocationCombobox
                  compact
                  value={batchLocation}
                  onChange={setBatchLocation}
                  locations={locations}
                  placeholder="批量指定库位标签..."
                />
              </div>
              <button
                type="button"
                onClick={() => applyBatchLocation(true)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                填入空库位
              </button>
              <button
                type="button"
                onClick={() => applyBatchLocation(false)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                全部覆盖
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-white text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pl-4 pr-2 w-8">
                    <input
                      type="checkbox"
                      checked={checkedCount === rows.length && rows.length > 0}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r) => ({ ...r, checked: e.target.checked }))
                        )
                      }
                      className="rounded border-slate-300"
                    />
                  </th>
                  <th className="px-2 py-2.5 min-w-[150px]">防重状态 / 原库位提示</th>
                  <th className="px-2 py-2.5 min-w-[160px]">型号 / 名称</th>
                  <th className="px-2 py-2.5 min-w-[150px]">核心参数</th>
                  <th className="px-2 py-2.5 min-w-[150px]">一级 / 二级分类</th>
                  <th className="px-2 py-2.5 w-28">封装规格</th>
                  <th className="px-2 py-2.5 w-20">入库数量</th>
                  <th className="px-2 py-2.5 min-w-[175px]">存放库位 (可新建)</th>
                  <th className="px-2 py-2.5 w-28">来源 / C编号</th>
                  <th className="py-2.5 pl-2 pr-4 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, idx) => {
                  const matched = row.matched_component;
                  const l2Options = categories[row.category_l1] || [];
                  return (
                    <tr
                      key={row._key}
                      className={
                        !row.checked
                          ? 'bg-slate-50/60 opacity-50'
                          : matched && row.useMerge
                          ? 'bg-emerald-50/30'
                          : 'bg-white'
                      }
                    >
                      <td className="py-2.5 pl-4 pr-2 align-top pt-3.5">
                        <input
                          type="checkbox"
                          checked={row.checked}
                          onChange={(e) =>
                            updateRow(idx, { checked: e.target.checked })
                          }
                          className="rounded border-slate-300"
                        />
                      </td>

                      <td className="px-2 py-2.5 align-top">
                        {matched ? (
                          <div className="space-y-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateRow(idx, { useMerge: !row.useMerge })
                              }
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                row.useMerge
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              <GitMerge className="w-3 h-3" />
                              {row.useMerge ? '合并累加库存' : '另建新条目'}
                            </button>
                            <div className="text-[11px] text-slate-600">
                              现存 <span className="font-mono font-bold">{matched.quantity}</span> 个
                              {matched.location_name ? (
                                <span className="ml-1 inline-flex items-center gap-0.5 font-medium text-emerald-700">
                                  · 📍{matched.location_name}
                                </span>
                              ) : (
                                <span className="text-slate-400"> · 原未设库位</span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                            <PlusCircle className="w-3 h-3" />
                            新元器件入库
                          </span>
                        )}
                      </td>

                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) => updateRow(idx, { name: e.target.value })}
                          className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </td>

                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="text"
                          value={row.specs}
                          onChange={(e) => updateRow(idx, { specs: e.target.value })}
                          placeholder="参数描述"
                          className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                        />
                      </td>

                      <td className="px-2 py-2.5 align-top space-y-1">
                        <select
                          value={row.category_l1}
                          onChange={(e) =>
                            updateRow(idx, { category_l1: e.target.value })
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-1.5 py-1 text-[11px] focus:border-indigo-500 focus:outline-none"
                        >
                          {l1List.map((c1) => (
                            <option key={c1} value={c1}>
                              {c1}
                            </option>
                          ))}
                        </select>
                        <select
                          value={row.category_l2}
                          onChange={(e) =>
                            updateRow(idx, { category_l2: e.target.value })
                          }
                          className="w-full rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-600 focus:border-indigo-500 focus:outline-none"
                        >
                          {l2Options.map((c2) => (
                            <option key={c2} value={c2}>
                              {c2}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="text"
                          value={row.package}
                          onChange={(e) =>
                            updateRow(idx, { package: e.target.value })
                          }
                          placeholder="0603/SOP-8"
                          className="w-full rounded-md border border-slate-300 px-2 py-1 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                        />
                      </td>

                      <td className="px-2 py-2.5 align-top">
                        <input
                          type="number"
                          min="1"
                          value={row.quantity}
                          onChange={(e) =>
                            updateRow(idx, { quantity: e.target.value })
                          }
                          className="w-full rounded-md border border-slate-300 px-2 py-1 font-mono text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </td>

                      <td className="px-2 py-2.5 align-top">
                        <LocationCombobox
                          compact
                          value={row.location_name}
                          onChange={(val) => updateRow(idx, { location_name: val })}
                          locations={locations}
                          placeholder="输入或选库位"
                        />
                      </td>

                      <td className="px-2 py-2.5 align-top space-y-1">
                        <select
                          value={row.source}
                          onChange={(e) =>
                            updateRow(idx, { source: e.target.value })
                          }
                          className="w-full rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px]"
                        >
                          <option value="立创商城">立创商城</option>
                          <option value="淘宝">淘宝</option>
                          <option value="天猫">天猫</option>
                          <option value="华强北/其他">华强北/其他</option>
                        </select>
                        <input
                          type="text"
                          value={row.lcsc_code}
                          onChange={(e) =>
                            updateRow(idx, {
                              lcsc_code: e.target.value.toUpperCase(),
                            })
                          }
                          placeholder="C编号(选填)"
                          className="w-full rounded-md border border-slate-200 px-1.5 py-0.5 font-mono text-[11px] uppercase"
                        />
                      </td>

                      <td className="py-2.5 pl-2 pr-4 align-top pt-3">
                        <button
                          type="button"
                          onClick={() =>
                            setRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-4">
            <button
              type="button"
              onClick={() => setRows([])}
              className="text-xs font-medium text-slate-500 hover:text-slate-700"
            >
              清空识别结果
            </button>
            <button
              type="button"
              disabled={submitting || checkedCount === 0}
              onClick={handleCommitImport}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {submitting
                  ? '正在写入元器件库...'
                  : `确认一键入库 (${checkedCount} 项)`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* 手机扫码拍照同步弹窗 */}
      {qrModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">
                  手机扫码拍照 · 自动同步解析
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="mt-1.5 text-xs text-slate-500">
              用手机系统相机或浏览器扫描下方二维码（<b>免输密码</b>），拍照确认后照片与解析清单会自动同步到此窗口。
            </p>

            {pairError && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {pairError}
              </div>
            )}

            <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-5">
              {pairStatus === 'parsing' ? (
                <div className="py-6 text-center space-y-3">
                  <Loader2 className="mx-auto h-10 w-10 animate-spin text-indigo-600" />
                  <p className="text-sm font-bold text-slate-800">
                    已收到手机传来的 {phonePreviews.length} 张照片！
                  </p>
                  <p className="text-xs text-slate-500">
                    正在调用多模态大模型识别元器件与封装，请稍候...
                  </p>
                  {phonePreviews.length > 0 && (
                    <div className="flex justify-center gap-2 pt-2">
                      {phonePreviews.map((src, i) => (
                        <img
                          key={i}
                          src={src}
                          alt="手机实拍"
                          className="h-14 w-18 rounded-md border border-slate-200 object-cover"
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : pairStatus === 'done' ? (
                <div className="py-6 text-center space-y-2">
                  <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600" />
                  <p className="text-sm font-bold text-emerald-700">
                    识别完成！已同步填入下方核对表
                  </p>
                </div>
              ) : qrDataUrl ? (
                <>
                  <div className="rounded-xl bg-white p-2 shadow-xs border border-slate-100">
                    <img
                      src={qrDataUrl}
                      alt="手机扫码拍照二维码"
                      className="h-52 w-52"
                    />
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-xs font-medium">
                    {pairStatus === 'phone_connected' ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-emerald-800">
                        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
                        手机已扫码连接！请在手机上拍照并点击「确认同步」
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        等待手机扫码连接中（20 分钟内有效）...
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <div className="py-12 text-xs text-slate-400">正在生成安全配对码...</div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={openPhoneQrModal}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-indigo-600"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                刷新二维码
              </button>
              {pairUrl && (
                <a
                  href={pairUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-indigo-600 hover:underline"
                >
                  新标签页模拟手机端打开
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
