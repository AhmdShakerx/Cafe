import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Coffee,
  Edit3,
  FolderPlus,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  createAdminCategory,
  createAdminMenuItem,
  deleteAdminCategory,
  deleteAdminMenuItem,
  fetchAdminCategories,
  fetchAdminMenuItems,
  toggleAdminMenuItemAvailability,
  updateAdminCategory,
  updateAdminMenuItem,
} from '../../api/admin';
import { extractApiError } from '../../api/client';
import { InlineAlertBanner } from '../../components/InlineAlertBanner';
import { useToast } from '../../context/ToastContext';
import { MenuCategory, MenuItem } from '../../types';

export const AdminMenuPage: React.FC = () => {
  const { showToast } = useToast();

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('all');

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<MenuCategory | null>(null);
  const [catName, setCatName] = useState('');
  const [catNameEn, setCatNameEn] = useState('');
  const [catSortOrder, setCatSortOrder] = useState(0);
  const [savingCat, setSavingCat] = useState(false);

  // Menu Item modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemNameEn, setItemNameEn] = useState('');
  const [itemCategoryId, setItemCategoryId] = useState<string>('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemCalories, setItemCalories] = useState('');
  const [itemNotes, setItemNotes] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemBadge, setItemBadge] = useState('');
  const [itemIsDrink, setItemIsDrink] = useState(true);
  const [itemAvailable, setItemAvailable] = useState(true);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [savingItem, setSavingItem] = useState(false);

  const loadMenuData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cats, menuItems] = await Promise.all([
        fetchAdminCategories(),
        fetchAdminMenuItems(),
      ]);
      setCategories(cats);
      setItems(menuItems);
    } catch (err) {
      setError(extractApiError(err, 'تعذّر تحميل بيانات المنيو والتصنيفات.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMenuData();
  }, [loadMenuData]);

  // Category modal helpers
  const openCreateCategory = () => {
    setEditingCat(null);
    setCatName('');
    setCatNameEn('');
    setCatSortOrder(categories.length + 1);
    setCatModalOpen(true);
  };

  const openEditCategory = (cat: MenuCategory) => {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatNameEn(cat.name_en || '');
    setCatSortOrder(cat.sort_order);
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;

    setSavingCat(true);
    try {
      if (editingCat) {
        const updated = await updateAdminCategory(editingCat.id, {
          name: catName.trim(),
          name_en: catNameEn.trim() || undefined,
          sort_order: catSortOrder,
        });
        setCategories((prev) =>
          prev.map((c) => (c.id === editingCat.id ? updated : c))
        );
        showToast('تم حفظ التصنيف ☕', `أصبح "${updated.name}" محدّثاً في المنيو.`, 'success');
      } else {
        const created = await createAdminCategory({
          name: catName.trim(),
          name_en: catNameEn.trim() || undefined,
          sort_order: catSortOrder,
        });
        setCategories((prev) => [...prev, created]);
        showToast('أضفنا التصنيف الجديد ✨', `"${created.name}" جاهز الآن لإضافة الأصناف.`, 'success');
      }
      setCatModalOpen(false);
    } catch (err) {
      showToast(extractApiError(err), undefined, 'error');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (cat: MenuCategory) => {
    if (!window.confirm(`هل أنت متأكد من حذف تصنيف "${cat.name}"؟`)) return;
    try {
      await deleteAdminCategory(cat.id);
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      if (activeCategoryFilter === String(cat.id)) {
        setActiveCategoryFilter('all');
      }
      showToast('تم حذف التصنيف', cat.name, 'espresso');
    } catch (err) {
      showToast(extractApiError(err), undefined, 'error');
    }
  };

  // Menu Item modal helpers
  const openCreateItem = () => {
    setEditingItem(null);
    setItemName('');
    setItemNameEn('');
    setItemCategoryId(
      categories[0] ? String(categories[0].id) : ''
    );
    setItemPrice('');
    setItemCalories('');
    setItemNotes('');
    setItemDesc('');
    setItemBadge('');
    setItemIsDrink(true);
    setItemAvailable(true);
    setImageFile(null);
    setImagePreview(null);
    setItemModalOpen(true);
  };

  const openEditItem = (item: MenuItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemNameEn(item.name_en || '');
    setItemCategoryId(String(item.category_id));
    setItemPrice(String(item.price));
    setItemCalories(item.calories !== null && item.calories !== undefined ? String(item.calories) : '');
    setItemNotes(item.tasting_notes || '');
    setItemDesc(item.description || '');
    setItemBadge(item.badge || '');
    setItemIsDrink(item.is_drink);
    setItemAvailable(item.is_available);
    setImageFile(null);
    setImagePreview(item.image_url || null);
    setItemModalOpen(true);
  };

  const handleImageSelection = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSaveMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim() || !itemPrice || !itemCategoryId) {
      showToast('يرجى إدخال اسم الصنف، التصنيف، والسعر', undefined, 'error');
      return;
    }

    const fd = new FormData();
    fd.append('name', itemName.trim());
    if (itemNameEn.trim()) fd.append('name_en', itemNameEn.trim());
    fd.append('category_id', itemCategoryId);
    fd.append('price', itemPrice);
    if (itemCalories.trim()) fd.append('calories', itemCalories.trim());
    if (itemNotes.trim()) fd.append('tasting_notes', itemNotes.trim());
    if (itemDesc.trim()) fd.append('description', itemDesc.trim());
    if (itemBadge.trim()) fd.append('badge', itemBadge.trim());
    fd.append('is_drink', itemIsDrink ? '1' : '0');
    fd.append('is_available', itemAvailable ? '1' : '0');
    if (imageFile) {
      fd.append('image', imageFile);
    }

    setSavingItem(true);
    try {
      if (editingItem) {
        const updated = await updateAdminMenuItem(editingItem.id, fd);
        setItems((prev) =>
          prev.map((i) => (i.id === editingItem.id ? updated : i))
        );
        showToast('تم تحديث الصنف ☕', `حفظنا تعديلات "${updated.name}" في المنيو.`, 'success');
      } else {
        const created = await createAdminMenuItem(fd);
        setItems((prev) => [created, ...prev]);
        showToast('أضفنا صنفاً جديداً للمنيو ✨', `"${created.name}" متاح الآن لضيوفك.`, 'success');
      }
      setItemModalOpen(false);
    } catch (err) {
      showToast(extractApiError(err, 'فشل حفظ الصنف.'), undefined, 'error');
    } finally {
      setSavingItem(false);
    }
  };

  const handleToggleAvailability = async (item: MenuItem) => {
    try {
      const updated = await toggleAdminMenuItemAvailability(
        item.id,
        !item.is_available
      );
      setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
      showToast(
        updated.is_available
          ? `تم تفعيل "${updated.name}" كمتوفر`
          : `تم تعيين "${updated.name}" كغير متوفر`,
        undefined,
        updated.is_available ? 'sage' : 'espresso'
      );
    } catch (err) {
      showToast(extractApiError(err), undefined, 'error');
    }
  };

  const handleDeleteItem = async (item: MenuItem) => {
    if (!window.confirm(`هل تريد حذف "${item.name}" نهائياً من المنيو؟`)) return;
    try {
      await deleteAdminMenuItem(item.id);
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      showToast('تم حذف الصنف من المنيو', item.name, 'espresso');
    } catch (err) {
      showToast(extractApiError(err), undefined, 'error');
    }
  };

  const filteredItems =
    activeCategoryFilter === 'all'
      ? items
      : items.filter((i) => String(i.category_id) === activeCategoryFilter);

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-espresso">
            إدارة المنيو والتصنيفات
          </h2>
          <p className="text-xs text-walnut mt-0.5">
            أضف الأصناف مع الصور والأسعار وحدّث حالة التوفر لحظياً
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={openCreateCategory}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-white text-espresso text-xs font-bold card-hairline hover:bg-linen transition"
          >
            <FolderPlus className="w-4 h-4 text-caramel" />
            <span>+ تصنيف جديد</span>
          </button>

          <button
            type="button"
            onClick={openCreateItem}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-espresso hover:bg-espresso-light text-oat text-xs font-extrabold shadow-sm transition"
          >
            <Plus className="w-4 h-4 text-caramel" />
            <span>+ إضافة صنف للمنيو</span>
          </button>
        </div>
      </div>

      {/* Categories Strip with Edit / Delete */}
      <div className="rounded-[22px] bg-white p-4 card-hairline shadow-card">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveCategoryFilter('all')}
            className={`shrink-0 px-4 py-2 rounded-full text-xs font-bold transition ${
              activeCategoryFilter === 'all'
                ? 'bg-espresso text-oat'
                : 'bg-oat text-walnut hover:text-espresso'
            }`}
          >
            الكل ({items.length})
          </button>

          {categories.map((cat) => {
            const active = activeCategoryFilter === String(cat.id);
            return (
              <div
                key={cat.id}
                className={`shrink-0 inline-flex items-center gap-1 rounded-full pl-2 pr-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'bg-espresso text-oat'
                    : 'bg-oat text-espresso card-hairline'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveCategoryFilter(String(cat.id))}
                >
                  {cat.name}
                </button>
                <button
                  type="button"
                  onClick={() => openEditCategory(cat)}
                  className={`p-1 rounded-full ${
                    active ? 'hover:bg-oat/15 text-caramel' : 'hover:bg-linen text-walnut'
                  }`}
                  title="تعديل التصنيف"
                >
                  <Edit3 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(cat)}
                  className={`p-1 rounded-full ${
                    active ? 'hover:bg-oat/15 text-oat/70' : 'hover:bg-linen text-walnut/70'
                  }`}
                  title="حذف التصنيف"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Menu Items Grid */}
      {error ? (
        <InlineAlertBanner
          tone="error"
          title="تعذّر تحميل المنيو"
          message={error}
          action={
            <button
              type="button"
              onClick={loadMenuData}
              className="px-3.5 py-2 rounded-xl bg-espresso text-oat text-xs font-bold"
            >
              إعادة المحاولة
            </button>
          }
        />
      ) : loading ? (
        <div className="py-16 flex flex-col items-center justify-center text-walnut">
          <Loader2 className="w-6 h-6 animate-spin text-caramel mb-2" />
          <span className="text-xs font-bold">جاري تحميل الأصناف...</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-[24px] bg-white p-12 card-hairline text-center">
          <Coffee className="w-10 h-10 text-walnut/40 mx-auto mb-2" />
          <p className="text-sm font-bold text-espresso">
            لا توجد أصناف في هذا التصنيف حالياً
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const catLabel =
              item.category_name ||
              categories.find((c) => String(c.id) === String(item.category_id))?.name ||
              '';

            return (
              <div
                key={item.id}
                className={`rounded-[22px] bg-white p-4 card-hairline shadow-card flex flex-col justify-between transition ${
                  !item.is_available ? 'opacity-70' : ''
                }`}
              >
                <div className="flex gap-3.5">
                  <div className="w-24 h-24 rounded-2xl bg-linen overflow-hidden shrink-0 flex items-center justify-center">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Coffee className="w-7 h-7 text-caramel/70" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[10px] font-bold text-caramel bg-caramel-soft px-2 py-0.5 rounded-full truncate">
                        {catLabel}
                      </span>
                      <span className="text-sm font-extrabold font-num text-espresso shrink-0">
                        {item.price} ج.م
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-espresso mt-1.5 truncate">
                      {item.name}
                    </h3>
                    {item.tasting_notes && (
                      <p className="text-[11px] text-walnut line-clamp-2 mt-0.5">
                        {item.tasting_notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-espresso/[0.06] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleAvailability(item)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      item.is_available
                        ? 'bg-sage-soft text-sage hover:bg-sage/20'
                        : 'bg-linen text-walnut hover:text-espresso'
                    }`}
                  >
                    {item.is_available ? 'متوفر ✓' : 'خلص (تفعيل)'}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditItem(item)}
                      className="p-2 rounded-xl bg-oat text-espresso hover:bg-linen transition"
                      title="تعديل"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item)}
                      className="p-2 rounded-xl bg-oat text-[#B4533C] hover:bg-[#FCEFE9] transition"
                      title="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CATEGORY CREATE / EDIT MODAL */}
      <AnimatePresence>
        {catModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCatModalOpen(false)}
            className="fixed inset-0 z-50 bg-espresso/55 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-[24px] bg-oat p-6 card-hairline shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-extrabold text-espresso">
                  {editingCat ? 'تعديل التصنيف' : 'تصنيف منيو جديد'}
                </h3>
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-linen text-walnut flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveCategory} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    اسم التصنيف بالعربية *
                  </label>
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="مثال: مشروبات باردة"
                    className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-semibold text-espresso card-hairline"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    الاسم بالإنجليزية (اختياري)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={catNameEn}
                    onChange={(e) => setCatNameEn(e.target.value)}
                    placeholder="Cold Drinks"
                    className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-num text-espresso card-hairline text-left"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    ترتيب الظهور
                  </label>
                  <input
                    type="number"
                    value={catSortOrder}
                    onChange={(e) => setCatSortOrder(Number(e.target.value))}
                    className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-num text-espresso card-hairline"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingCat}
                  className="w-full py-3 rounded-2xl bg-espresso text-oat text-xs font-extrabold flex items-center justify-center gap-2"
                >
                  {savingCat && <Loader2 className="w-4 h-4 animate-spin text-caramel" />}
                  <span>حفظ التصنيف</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MENU ITEM CREATE / EDIT + IMAGE UPLOAD MODAL */}
      <AnimatePresence>
        {itemModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setItemModalOpen(false)}
            className="fixed inset-0 z-50 bg-espresso/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-t-[24px] sm:rounded-[24px] bg-oat p-5 sm:p-6 max-h-[90vh] overflow-y-auto card-hairline shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-extrabold text-espresso">
                  {editingItem ? 'تعديل الصنف' : 'إضافة صنف جديد للمنيو'}
                </h3>
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-linen text-walnut flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveMenuItem} className="space-y-3.5">
                {/* Image Upload */}
                <div>
                  <label className="block text-xs font-bold text-espresso mb-1.5">
                    صورة الصنف (Image Upload)
                  </label>
                  <label className="flex items-center gap-3.5 p-3 rounded-2xl bg-white card-hairline cursor-pointer hover:bg-linen/40 transition">
                    <div className="w-16 h-16 rounded-xl bg-linen overflow-hidden flex items-center justify-center shrink-0">
                      {imagePreview ? (
                        <img
                          src={imagePreview}
                          alt="معاينة"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImagePlus className="w-6 h-6 text-caramel" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-espresso">
                        {imageFile ? imageFile.name : 'اختر صورة عالية الجودة للصنف'}
                      </p>
                      <p className="text-[11px] text-walnut mt-0.5">
                        JPG, PNG أو WEBP — تُرفع مباشرة كـ Multipart FormData
                      </p>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageSelection}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1">
                      اسم الصنف بالعربية *
                    </label>
                    <input
                      type="text"
                      required
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder="سبانيش لاتيه بارد"
                      className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-semibold text-espresso card-hairline"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1">
                      الاسم بالإنجليزية
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={itemNameEn}
                      onChange={(e) => setItemNameEn(e.target.value)}
                      placeholder="Iced Spanish Latte"
                      className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-num text-espresso card-hairline text-left"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1">
                      التصنيف *
                    </label>
                    <select
                      required
                      value={itemCategoryId}
                      onChange={(e) => setItemCategoryId(e.target.value)}
                      className="w-full rounded-xl bg-white px-3 py-2.5 text-xs font-bold text-espresso card-hairline"
                    >
                      <option value="" disabled>
                        اختر التصنيف
                      </option>
                      {categories.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1">
                      السعر (ج.م) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      dir="ltr"
                      value={itemPrice}
                      onChange={(e) => setItemPrice(e.target.value)}
                      placeholder="155"
                      className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-num text-espresso card-hairline text-left"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1">
                      السعرات (kcal)
                    </label>
                    <input
                      type="number"
                      dir="ltr"
                      value={itemCalories}
                      onChange={(e) => setItemCalories(e.target.value)}
                      placeholder="220"
                      className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs font-num text-espresso card-hairline text-left"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1">
                      إيحاءات التذوق (Tasting Notes)
                    </label>
                    <input
                      type="text"
                      value={itemNotes}
                      onChange={(e) => setItemNotes(e.target.value)}
                      placeholder="كراميل · شوكولاتة بالحليب"
                      className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs text-espresso card-hairline"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-espresso mb-1">
                      شارة مميزة (اختياري)
                    </label>
                    <input
                      type="text"
                      value={itemBadge}
                      onChange={(e) => setItemBadge(e.target.value)}
                      placeholder="الأكثر طلباً"
                      className="w-full rounded-xl bg-white px-3.5 py-2.5 text-xs text-espresso card-hairline"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-espresso mb-1">
                    وصف الصنف
                  </label>
                  <textarea
                    rows={2}
                    value={itemDesc}
                    onChange={(e) => setItemDesc(e.target.value)}
                    className="w-full rounded-xl bg-white px-3.5 py-2 text-xs text-espresso card-hairline resize-none"
                  />
                </div>

                <div className="flex items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-espresso cursor-pointer">
                    <input
                      type="checkbox"
                      checked={itemIsDrink}
                      onChange={(e) => setItemIsDrink(e.target.checked)}
                      className="rounded accent-espresso"
                    />
                    <span>مشروب (يقبل تخصيص اللبن والسكر)</span>
                  </label>

                  <label className="inline-flex items-center gap-2 text-xs font-bold text-espresso cursor-pointer">
                    <input
                      type="checkbox"
                      checked={itemAvailable}
                      onChange={(e) => setItemAvailable(e.target.checked)}
                      className="rounded accent-sage"
                    />
                    <span>متوفر حالياً</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingItem}
                  className="w-full py-3.5 rounded-2xl bg-espresso hover:bg-espresso-light disabled:opacity-60 text-oat text-xs font-extrabold flex items-center justify-center gap-2 transition"
                >
                  {savingItem && (
                    <Loader2 className="w-4 h-4 animate-spin text-caramel" />
                  )}
                  <span>{editingItem ? 'حفظ التعديلات' : 'إضافة الصنف للمنيو'}</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
