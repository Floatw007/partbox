import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  Image as ImageIcon,
  CheckCircle2,
  Trash2,
  Send,
  Loader2,
  AlertCircle,
  Cpu,
  Plus,
  ZoomIn,
  X,
} from 'lucide-react';
import { compressImageFile } from '../utils/imageCompress';

/**
 * 手机扫码后打开的免登录专属拍照确认页 (?pair=xxx)
 */
export default function MobileCaptureView({ pairToken }) {
  const [linkState, setLinkState] = useState('connecting'); // connecting | ready | expired
  const [photos, setPhotos] = useState([]); // [{ file, previewUrl }]
  const [zoomUrl, setZoomUrl] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState(null); // { item_count }
  const [error, setError] = useState('');

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  useEffect(() => {
    fetch(`/api/vision/pair/${encodeURIComponent(pairToken)}/claim`, {
      method: 'POST',
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('二维码已过期');
        setLinkState('ready');
      })
      .catch(() => {
        setLinkState('expired');
      });
  }, [pairToken]);

  const handleSelectFiles = async (fileList) => {
    if (!fileList || !fileList.length) return;
    setError('');
    setSyncResult(null);
    const incoming = Array.from(fileList).filter((f) =>
      f.type.startsWith('image/')
    );
    if (!incoming.length) return;

    const processed = [];
    for (const rawFile of incoming.slice(0, 5 - photos.length)) {
      const compressed = await compressImageFile(rawFile);
      processed.push({
        file: compressed,
        previewUrl: URL.createObjectURL(compressed),
        sizeKB: Math.round(compressed.size / 1024),
      });
    }
    setPhotos((prev) => [...prev, ...processed].slice(0, 5));
  };

  const removePhoto = (idx) => {
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleConfirmSync = async () => {
    if (!photos.length) return;
    setSyncing(true);
    setError('');
    try {
      const fd = new FormData();
      photos.forEach((p) => fd.append('files', p.file));

      const res = await fetch(
        `/api/vision/pair/${encodeURIComponent(pairToken)}/upload`,
        {
          method: 'POST',
          body: fd,
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || `上传解析失败 (${res.status})`);
      }
      setSyncResult(data);
      setPhotos([]);
    } catch (err) {
      setError(err.message || '同步失败，请重试');
    } finally {
      setSyncing(false);
    }
  };

  if (linkState === 'connecting') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-900 p-6 text-white">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
        <p className="mt-3 text-sm text-slate-300">正在与电脑端建立加密配对连接...</p>
      </div>
    );
  }

  if (linkState === 'expired') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-900 p-6 text-center text-white">
        <AlertCircle className="h-12 w-12 text-rose-400" />
        <h2 className="mt-3 text-lg font-bold">配对二维码已过期</h2>
        <p className="mt-2 text-xs text-slate-400">
          请在电脑网页重新点击「手机扫码拍照同步」刷新二维码后再扫一次。
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      {/* 顶部栏 */}
      <header className="border-b border-white/10 bg-slate-900/90 px-4 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600">
            <Cpu className="h-4 w-4 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold">PartBox 手机拍照传图台</h1>
            <p className="text-[11px] text-emerald-400">● 已与电脑网页实时连接</p>
          </div>
        </div>
        <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-xs text-slate-300">
          {photos.length} / 5 张
        </span>
      </header>

      <main className="flex-1 p-4 space-y-4 max-w-lg mx-auto w-full">
        {/* 隐藏的相机与相册 input */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            handleSelectFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            handleSelectFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {/* 拍摄建议提示 */}
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/40 p-3.5 text-xs text-indigo-200 leading-relaxed">
          💡 <b>拍摄技巧</b>：支持直接拍<b>立创纸质发货单</b>、把多包<b>立创防静电袋标签平铺合拍</b>，或从相册选择<b>淘宝/立创购买截图</b>。拍完先确认字迹清晰再点同步。
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-3.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* 同步成功反馈卡片 */}
        {syncResult && (
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/50 p-5 text-center space-y-3">
            <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-emerald-300">
                同步并解析成功！
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                AI 已从照片中提取出{' '}
                <span className="font-mono text-sm font-bold text-white">
                  {syncResult.item_count}
                </span>{' '}
                项元器件，并已自动显示在你的电脑核对台上！
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSyncResult(null);
                cameraInputRef.current?.click();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white active:scale-95"
            >
              <Camera className="w-4 h-4" />
              继续拍下一批元器件
            </button>
          </div>
        )}

        {/* 尚未拍照时的大按钮区 */}
        {photos.length === 0 ? (
          <div className="pt-2 space-y-3">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-2.5 rounded-2xl bg-indigo-600 py-10 text-white shadow-lg shadow-indigo-600/25 active:scale-[0.99]"
            >
              <Camera className="h-11 w-11" />
              <span className="text-base font-bold">调用相机拍照</span>
              <span className="text-xs text-indigo-200">
                拍发货清单 / 元器件包装袋贴纸
              </span>
            </button>

            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-slate-900 py-4 text-sm font-semibold text-slate-200 active:bg-slate-800"
            >
              <ImageIcon className="h-5 w-5 text-slate-400" />
              <span>从手机相册选择订单截图</span>
            </button>
          </div>
        ) : (
          /* 已拍照片预览确认区 */
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                请确认照片字迹清晰（点击图片可放大检查）：
              </span>
              <button
                type="button"
                onClick={() => setPhotos([])}
                className="text-xs text-rose-400"
              >
                全部重拍
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {photos.map((p, idx) => (
                <div
                  key={idx}
                  className="relative overflow-hidden rounded-xl border border-white/15 bg-slate-900 aspect-[4/3]"
                >
                  <img
                    src={p.previewUrl}
                    alt={`拍图 ${idx + 1}`}
                    onClick={() => setZoomUrl(p.previewUrl)}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setZoomUrl(p.previewUrl)}
                    className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-black/65 px-2 py-0.5 text-[10px] text-slate-200"
                  >
                    <ZoomIn className="w-3 h-3" /> {p.sizeKB}KB
                  </button>
                  <button
                    type="button"
                    onClick={() => removePhoto(idx)}
                    disabled={syncing}
                    className="absolute right-1.5 top-1.5 rounded-lg bg-rose-600/90 p-1.5 text-white shadow"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {/* 继续补拍按钮 */}
              {photos.length < 5 && !syncing && (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/20 bg-slate-900/60 py-3 text-xs font-medium text-slate-300"
                  >
                    <Plus className="w-5 h-5 text-indigo-400" />
                    <span>再拍一张</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="rounded-xl border border-white/10 bg-slate-900 py-2 text-[11px] text-slate-400"
                  >
                    相册加选
                  </button>
                </div>
              )}
            </div>

            {/* 底部确认同步主按钮 */}
            <div className="pt-2">
              <button
                type="button"
                disabled={syncing}
                onClick={handleConfirmSync}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-4 text-base font-bold text-white shadow-lg shadow-emerald-600/25 disabled:opacity-60"
              >
                {syncing ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>正在同步照片并调用 AI 解析清单...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-5 w-5" />
                    <span>确认照片 · 同步到网站解析 ({photos.length} 张)</span>
                  </>
                )}
              </button>
              {syncing && (
                <p className="mt-2 text-center text-[11px] text-slate-400">
                  电脑端页面已同步收到你的照片预览，AI 解析约需 5~20 秒，请勿关闭页面
                </p>
              )}
            </div>
          </div>
        )}
      </main>

      {/* 全屏放大检查照片字迹弹窗 */}
      {zoomUrl && (
        <div
          onClick={() => setZoomUrl('')}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3"
        >
          <button
            type="button"
            onClick={() => setZoomUrl('')}
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={zoomUrl}
            alt="放大预览"
            className="max-h-[90vh] max-w-full rounded-lg object-contain"
          />
        </div>
      )}
    </div>
  );
}
