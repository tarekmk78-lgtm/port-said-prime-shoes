import { useState, useRef, useEffect } from 'react';
import { Upload, X, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

interface ImageUploaderProps {
  onUpload?: (url: string) => void;
  currentImage?: string;
  value?: string[];
  onChange?: (urls: string[]) => void;
  multiple?: boolean;
  bucket?: string;
  folder?: string;
}

const R2_PUBLIC_BASE_URL = 'https://pub-06f25ec9e1df4de1adb80f17a4b120fb.r2.dev';

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
    reader.readAsDataURL(file);
  });
}

export function ImageUploader({
  onUpload,
  currentImage,
  value,
  onChange,
  multiple = false,
  folder = 'products',
}: ImageUploaderProps) {
  const isMulti = Boolean(multiple || Array.isArray(value) || onChange);
  const [uploading, setUploading] = useState(false);
  const [singlePreview, setSinglePreview] = useState(currentImage || '');
  const [multiUrls, setMultiUrls] = useState<string[]>(value || []);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (Array.isArray(value)) {
      setMultiUrls(value);
    }
  }, [value]);

  useEffect(() => {
    if (typeof currentImage === 'string') {
      setSinglePreview(currentImage);
    }
  }, [currentImage]);

  const uploadSingleFile = async (file: File): Promise<string> => {
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      throw new Error('يرجى اختيار صورة فقط (JPG, PNG, WebP)');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('حجم الصورة يجب أن يكون أقل من 5 ميجا');
    }

    const base64 = await fileToDataUrl(file);
    const cleanFolder = folder.replace(/^\/+|\/+$/g, '') || 'products';

    const response = await fetch('/api/upload-r2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base64,
        contentType: file.type,
        fileName: file.name,
        folder: cleanFolder,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.error || 'فشل رفع الصورة إلى Cloudflare R2');
    }

    const publicUrl: string =
      data?.url ||
      (data?.key
        ? `${R2_PUBLIC_BASE_URL}/${String(data.key).replace(/^\/+/, '')}`
        : '');

    if (!publicUrl) {
      throw new Error('لم يتم استلام رابط الصورة من الخادم');
    }

    return publicUrl;
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploading(true);
    try {
      if (isMulti) {
        const uploadedUrls: string[] = [];
        for (const file of files) {
          const url = await uploadSingleFile(file);
          uploadedUrls.push(url);
        }
        const nextUrls = [...multiUrls, ...uploadedUrls];
        setMultiUrls(nextUrls);
        onChange?.(nextUrls);
        toast.success(
          uploadedUrls.length > 1
            ? `تم رفع ${uploadedUrls.length} صور إلى R2`
            : 'تم رفع الصورة إلى R2'
        );
      } else {
        const url = await uploadSingleFile(files[0]);
        setSinglePreview(url);
        onUpload?.(url);
        toast.success('تم رفع الصورة بنجاح');
      }
    } catch (error) {
      console.error('❌ خطأ في رفع الصورة:', error);
      const errorMessage = error instanceof Error ? error.message : 'خطأ غير معروف';
      toast.error(`فشل في رفع الصورة: ${errorMessage}`);
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const removeSingle = () => {
    setSinglePreview('');
    onUpload?.('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAtIndex = (idx: number) => {
    const nextUrls = multiUrls.filter((_, i) => i !== idx);
    setMultiUrls(nextUrls);
    onChange?.(nextUrls);
  };

  return (
    <div className="space-y-4">
      {isMulti ? (
        <>
          {multiUrls.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {multiUrls.map((url, idx) => (
                <div key={`${url}-${idx}`} className="relative group">
                  <img
                    src={url}
                    alt={`صورة ${idx + 1}`}
                    className="w-full h-36 object-cover rounded-lg border border-gray-200"
                  />
                  <button
                    type="button"
                    onClick={() => removeAtIndex(idx)}
                    className="absolute top-1.5 right-1.5 p-1.5 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
                    title="إزالة الصورة"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div
            onClick={() => !uploading && fileInputRef.current?.click()}
            className="w-full h-40 border-2 border-dashed border-gray-300 rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-[#B8956E] transition-colors bg-gray-50"
          >
            {uploading ? (
              <Loader2 className="h-10 w-10 text-[#B8956E] animate-spin" />
            ) : (
              <>
                <Upload className="h-10 w-10 text-gray-400 mb-2" />
                <p className="text-gray-600 font-medium">اضغط لرفع صور المنتج</p>
                <p className="text-gray-400 text-sm mt-1">JPG, PNG, WebP (أقل من 5 ميجا لكل صورة)</p>
              </>
            )}
          </div>
        </>
      ) : singlePreview ? (
        <div className="relative">
          <img
            src={singlePreview}
            alt="معاينة الصورة"
            className="w-full h-64 object-cover rounded-lg border border-gray-200"
          />
          <button
            type="button"
            onClick={removeSingle}
            className="absolute top-2 right-2 p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
            title="إزالة الصورة"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      ) : (
        <div
          onClick={() => !uploading && fileInputRef.current?.click()}
          className="w-full h-64 border-2 border-dashed border-gray-300 rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-[#B8956E] transition-colors bg-gray-50"
        >
          {uploading ? (
            <Loader2 className="h-12 w-12 text-[#B8956E] animate-spin" />
          ) : (
            <>
              <Upload className="h-12 w-12 text-gray-400 mb-2" />
              <p className="text-gray-600 font-medium">اضغط لرفع صورة</p>
              <p className="text-gray-400 text-sm mt-1">JPG, PNG, WebP (أقل من 5 ميجا)</p>
            </>
          )}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple={isMulti}
        accept="image/jpeg,image/jpg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
        disabled={uploading}
      />
    </div>
  );
}
