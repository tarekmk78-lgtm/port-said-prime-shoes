import React, { useRef, useState } from 'react';
import { useI18n } from '../../lib/i18n';
import { Upload, X, Loader2, ImagePlus, GripVertical } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  horizontalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const R2_PUBLIC_BASE_URL = 'https://pub-06f25ec9e1df4de1adb80f17a4b120fb.r2.dev';

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function SortableImage({
  url,
  index,
  onRemove,
}: {
  url: string;
  index: number;
  onRemove: (index: number) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: url });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : 0,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="relative w-20 h-20 rounded-md overflow-hidden border border-gray-200 group cursor-move"
    >
      <img
        loading="lazy"
        decoding="async"
        src={url}
        alt=""
        className="w-full h-full object-cover pointer-events-none"
      />

      <div
        {...attributes}
        {...listeners}
        className="absolute top-0 left-0 right-0 bottom-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
      >
        <GripVertical className="h-5 w-5 text-white" />
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRemove(index);
        }}
        className="absolute top-1 right-1 p-0.5 bg-red-500 rounded-full text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600"
      >
        <X className="h-3 w-3" />
      </button>

      <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-[10px] text-center py-0.5">
        {index + 1}
      </div>
    </div>
  );
}

interface ImageUploaderProps {
  bucket?: 'product-images' | 'category-images' | 'site-media' | 'brands';
  folder?: string;
  value: string[];
  onChange: (urls: string[]) => void;
  multiple?: boolean;
  label?: string;
}

export function ImageUploader({
  bucket = 'product-images',
  folder,
  value,
  onChange,
  multiple = true,
  label,
}: ImageUploaderProps) {
  const { language } = useI18n();
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  async function uploadToR2(file: File): Promise<string> {
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      throw new Error(
        language === 'ar'
          ? 'يرجى اختيار صورة JPG أو PNG أو WebP'
          : 'Please choose a JPG, PNG, or WebP image'
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error(
        language === 'ar'
          ? 'حجم الصورة يجب أن يكون أقل من 5 ميجا'
          : 'Image size must be under 5MB'
      );
    }

    const base64 = await fileToDataUrl(file);
    const targetFolder = (folder || (bucket === 'product-images' ? 'products' : bucket))
      .replace(/^\/+|\/+$/g, '');

    const response = await fetch('/api/upload-r2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base64,
        contentType: file.type,
        fileName: file.name,
        folder: targetFolder,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.error || 'Failed to upload to R2');
    }

    const publicUrl: string =
      data?.url ||
      (data?.key
        ? `${R2_PUBLIC_BASE_URL}/${String(data.key).replace(/^\/+/, '')}`
        : '');

    if (!publicUrl) {
      throw new Error('No public URL returned from R2 upload');
    }

    return publicUrl;
  }

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);

    try {
      const uploaded: string[] = [];

      for (const file of Array.from(files)) {
        const url = await uploadToR2(file);
        uploaded.push(url);
      }

      onChange(multiple ? [...value, ...uploaded] : uploaded);
      toast.success(
        language === 'ar' ? 'تم رفع الصورة بنجاح' : 'Image uploaded successfully'
      );
    } catch (error: any) {
      console.error('Upload error:', error);
      toast.error(
        error?.message ||
          (language === 'ar' ? 'فشل رفع الصورة' : 'Image upload failed')
      );
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  function removeAt(index: number) {
    onChange(value.filter((_, i) => i !== index));
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = value.findIndex((img) => img === active.id);
      const newIndex = value.findIndex((img) => img === over.id);
      const newOrder = arrayMove(value, oldIndex, newIndex);
      onChange(newOrder);

      toast.success(
        language === 'ar' ? 'تم تغيير ترتيب الصور' : 'Image order updated'
      );
    }
  }

  return (
    <div className="w-full">
      {label && (
        <label className="block text-sm font-medium text-gray-700 mb-1.5">
          {label}
        </label>
      )}

      {value.length > 0 && (
        <div className="mb-3">
          <p className="text-xs text-gray-500 mb-2">
            {language === 'ar'
              ? 'اسحب الصور لتغيير ترتيبها (الصورة الأولى هي الصورة الرئيسية)'
              : 'Drag images to reorder (first image is the main image)'}
          </p>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={value}
              strategy={horizontalListSortingStrategy}
            >
              <div className="flex flex-wrap gap-3">
                {value.map((url, i) => (
                  <SortableImage
                    key={url}
                    url={url}
                    index={i}
                    onRemove={removeAt}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="w-20 h-20 rounded-md border-2 border-dashed border-gray-300 flex flex-col items-center justify-center text-gray-400 hover:border-[#B8956E] hover:text-[#B8956E] transition-colors disabled:opacity-50"
        >
          {uploading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <>
              <ImagePlus className="h-5 w-5 mb-1" />
              <span className="text-[10px]">
                {language === 'ar' ? 'إضافة' : 'Add'}
              </span>
            </>
          )}
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        multiple={multiple}
        onChange={(e) => handleFiles(e.target.files)}
        className="hidden"
      />

      <p className="text-xs text-gray-400 flex items-center gap-1.5 mt-2">
        <Upload className="h-3 w-3" />
        {language === 'ar'
          ? 'JPG, PNG, WebP حتى 5MB لكل صورة • اسحب لتغيير الترتيب'
          : 'JPG, PNG, WebP up to 5MB each • Drag to reorder'}
      </p>
    </div>
  );
}
