import { useState, useRef } from 'react';
import { Upload, X, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

interface ImageUploaderProps {
  onUpload: (url: string) => void;
  currentImage?: string;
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
  folder = 'hero-images',
}: ImageUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(currentImage || '');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      toast.error('يرجى اختيار صورة فقط (JPG, PNG, WebP)');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('حجم الصورة يجب أن يكون أقل من 5 ميجا');
      return;
    }

    setUploading(true);

    try {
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

      setPreview(publicUrl);
      onUpload(publicUrl);
      toast.success('تم رفع الصورة بنجاح');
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

  const removeImage = () => {
    setPreview('');
    onUpload('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-4">
      {preview ? (
        <div className="relative">
          <img
            src={preview}
            alt="معاينة الصورة"
            className="w-full h-64 object-cover rounded-lg border border-gray-200"
            onError={() => {
              console.error('❌ فشل تحميل المعاينة:', preview);
            }}
          />
          <button
            type="button"
            onClick={removeImage}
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
        accept="image/jpeg,image/jpg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
        disabled={uploading}
      />
    </div>
  );
}
