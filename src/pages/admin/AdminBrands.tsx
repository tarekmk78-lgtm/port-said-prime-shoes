import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import toast from 'react-hot-toast';
import { Plus, Trash2, Edit2, Award, Upload } from 'lucide-react';

interface Brand {
  id: string;
  name: string;
  name_ar: string;
  name_en: string;
  slug: string;
  logo_url?: string | null;
  is_active: boolean;
}

export function AdminBrands() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    name_ar: '',
    name_en: '',
    logo_url: '',
    is_active: true,
  });

  useEffect(() => {
    fetchBrands();
  }, []);

  const fetchBrands = async () => {
    try {
      const { data, error } = await supabase
        .from('brands')
        .select('*')
        .order('name', { ascending: true });

      if (error) throw error;
      setBrands(data || []);
    } catch (error) {
      console.error('Error fetching brands:', error);
      toast.error('فشل في تحميل الماركات: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadingLogo(true);
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('folder', 'brands');

      const res = await fetch('/api/upload-r2', {
        method: 'POST',
        body,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || `Upload failed (${res.status})`);
      }

      setFormData((prev) => ({ ...prev, logo_url: data.url }));
      toast.success('تم رفع لوجو الماركة على R2 بنجاح');
    } catch (error: any) {
      console.error('Error uploading brand logo:', error);
      toast.error(error?.message || 'فشل في رفع اللوجو');
    } finally {
      setUploadingLogo(false);
      event.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const slug =
      formData.name_en.toLowerCase().replace(/\s+/g, '-') ||
      formData.name.toLowerCase().replace(/\s+/g, '-');

    const payload = {
      name: formData.name,
      name_ar: formData.name_ar,
      name_en: formData.name_en,
      logo_url: formData.logo_url || null,
      is_active: formData.is_active,
    };

    try {
      if (editingId) {
        const { error } = await supabase
          .from('brands')
          .update({
            ...payload,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingId);

        if (error) throw error;
        toast.success('تم تحديث الماركة بنجاح');
      } else {
        const { error } = await supabase
          .from('brands')
          .insert([
            {
              ...payload,
              slug,
              created_at: new Date().toISOString(),
            },
          ]);

        if (error) throw error;
        toast.success('تم إضافة الماركة بنجاح');
      }

      setShowForm(false);
      setEditingId(null);
      setFormData({ name: '', name_ar: '', name_en: '', logo_url: '', is_active: true });
      fetchBrands();
    } catch (error) {
      console.error('Error saving brand:', error);
      toast.error('فشل في حفظ الماركة');
    }
  };

  const handleEdit = (brand: Brand) => {
    setFormData({
      name: brand.name,
      name_ar: brand.name_ar,
      name_en: brand.name_en,
      logo_url: brand.logo_url || '',
      is_active: brand.is_active,
    });
    setEditingId(brand.id);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('هل أنت متأكد من حذف هذه الماركة؟')) return;

    try {
      const { error } = await supabase.from('brands').delete().eq('id', id);
      if (error) throw error;
      toast.success('تم حذف الماركة بنجاح');
      fetchBrands();
    } catch (error) {
      console.error('Error deleting brand:', error);
      toast.error('فشل في حذف الماركة');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#B8956E]"></div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-900">إدارة الماركات</h1>
        <Button onClick={() => setShowForm(!showForm)} className="flex items-center gap-2">
          <Plus className="h-5 w-5" />
          {showForm ? 'إلغاء' : 'إضافة ماركة جديدة'}
        </Button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-sm p-6 space-y-6">
          <h2 className="text-xl font-semibold mb-4">
            {editingId ? 'تعديل الماركة' : 'إضافة ماركة جديدة'}
          </h2>

          <Input
            label="الاسم (عربي)"
            value={formData.name_ar}
            onChange={(e) => setFormData({ ...formData, name_ar: e.target.value })}
            required
            placeholder="مثال: كلاركس"
          />

          <Input
            label="الاسم (English)"
            value={formData.name_en}
            onChange={(e) => setFormData({ ...formData, name_en: e.target.value })}
            required
            placeholder="Example: Clarks"
          />

          <Input
            label="الاسم العام"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
            placeholder="Clarks"
          />

          <div className="space-y-3">
            <label className="block text-sm font-medium text-gray-700">شعار الماركة (R2)</label>
            {formData.logo_url && (
              <div className="w-24 h-24 rounded-lg border border-gray-200 bg-gray-50 p-2 flex items-center justify-center overflow-hidden">
                <img
                  src={formData.logo_url}
                  alt="Brand logo preview"
                  className="max-w-full max-h-full object-contain"
                />
              </div>
            )}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#B8956E] bg-[#B8956E] px-4 py-2 text-sm font-medium text-white hover:bg-[#a77d55]">
              <Upload className="h-4 w-4" />
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
              {uploadingLogo ? 'جارٍ الرفع...' : 'رفع شعار على R2'}
            </label>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">نشط</label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.is_active}
                onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                className="w-4 h-4"
              />
              <span>ماركة نشطة</span>
            </label>
          </div>

          <div className="flex gap-4">
            <Button type="submit" className="flex-1" disabled={uploadingLogo}>
              {editingId ? 'تحديث' : 'إضافة'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
            >
              إلغاء
            </Button>
          </div>
        </form>
      )}

      <div className="grid gap-4">
        {brands.length === 0 ? (
          <div className="text-center py-12 bg-gray-50 rounded-xl">
            <Award className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">لا توجد ماركات حالياً</p>
            <Button onClick={() => setShowForm(true)} className="mt-4">
              أضف أول ماركة
            </Button>
          </div>
        ) : (
          brands.map((brand) => (
            <div key={brand.id} className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center overflow-hidden">
                    {brand.logo_url ? (
                      <img
                        src={brand.logo_url}
                        alt={brand.name}
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <Award className="h-6 w-6 text-[#B8956E]" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold text-lg">
                      {brand.name_ar} / {brand.name_en}
                    </h3>
                    <p className="text-sm text-gray-500">Slug: {brand.slug}</p>
                    <span
                      className={`inline-block mt-1 px-2 py-1 rounded text-xs ${
                        brand.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                      }`}
                    >
                      {brand.is_active ? 'نشط' : 'غير نشط'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleEdit(brand)}
                    className="p-2 rounded-lg hover:bg-blue-50 text-blue-600"
                  >
                    <Edit2 className="h-5 w-5" />
                  </button>
                  <button
                    onClick={() => handleDelete(brand.id)}
                    className="p-2 rounded-lg hover:bg-red-50 text-red-600"
                  >
                    <Trash2 className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
