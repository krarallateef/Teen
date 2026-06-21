// t:\KIDAPro\client\src\PropertiesPage.jsx
import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSort, faSortUp, faSortDown, faCheck, faTimes, faPen, faTrash, faEdit, faPlus, faMagic } from '@fortawesome/free-solid-svg-icons';
import './App.css';
import { autoTranslate } from './helpers.js';
import { toast } from 'react-toastify';

// دالة مساعدة لتوليد Slug صديق للسيو والروابط بناءً على قاموس مصغر
const generateSlug = (text) => {
    if (!text) return '';
    const dictionary = {
        'احمر': 'red', 'أحمر': 'red', 'ازرق': 'blue', 'أزرق': 'blue', 'اخضر': 'green', 'أخضر': 'green',
        'اصفر': 'yellow', 'أصفر': 'yellow', 'اسود': 'black', 'أسود': 'black', 'ابيض': 'white', 'أبيض': 'white',
        'وردي': 'pink', 'زهري': 'pink', 'بنفسجي': 'purple', 'برتقالي': 'orange', 'رصاصي': 'gray', 'رمادي': 'gray',
        'سنوات': 'years', 'سنة': 'year', 'اشهر': 'months', 'شهر': 'month',
        'كبير': 'large', 'صغير': 'small', 'متوسط': 'medium'
    };

    // فصل الأرقام عن الكلمات للتعرف عليها في القاموس (مثال: 15سنة -> 15 سنة)
    let spacedText = text.replace(/([0-9]+)([a-zA-Z\u0600-\u06FF]+)/g, '$1 $2').replace(/([a-zA-Z\u0600-\u06FF]+)([0-9]+)/g, '$1 $2');

    let translatedText = spacedText.split(' ').map(word => {
        let cleanWord = word.replace(/[\u064B-\u065F]/g, ''); // إزالة التشكيل
        return dictionary[cleanWord] || cleanWord;
    }).join(' ');

    const arabicToEnglishMap = {
        'ا': 'a', 'أ': 'a', 'إ': 'e', 'آ': 'a', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'j', 'ح': 'h', 'خ': 'kh',
        'د': 'd', 'ذ': 'th', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z',
        'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'w',
        'ي': 'y', 'ة': 'h', 'ى': 'a', 'ئ': 'e', 'ء': 'a', 'ؤ': 'o'
    };

    return translatedText.split('').map(char => arabicToEnglishMap[char] || char).join('')
        .toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-');
};

const PropertiesPage = () => {
    const [properties, setProperties] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeLang, setActiveLang] = useState('ar');
    const [isTranslating, setIsTranslating] = useState(false);
    const [formData, setFormData] = useState({
        id: null,
        name: '',
        name_en: '',
        name_ku: '',
        slug: '',
        type: 'text'
    });
    const [isEditing, setIsEditing] = useState(false);
    const [newAttrName, setNewAttrName] = useState({});
    const [newAttrValueEn, setNewAttrValueEn] = useState({});
    const [newAttrValueKu, setNewAttrValueKu] = useState({});
    const [newAttrSlug, setNewAttrSlug] = useState({});
    const [newAttrDisplay, setNewAttrDisplay] = useState({});
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'ascending' });
    const [editingAttributeId, setEditingAttributeId] = useState(null);
    const [editAttrValue, setEditAttrValue] = useState('');
    const [editAttrValueEn, setEditAttrValueEn] = useState('');
    const [editAttrValueKu, setEditAttrValueKu] = useState('');
    const [editAttrSlug, setEditAttrSlug] = useState('');
    const [editAttrDisplay, setEditAttrDisplay] = useState('');
    const [draggingAttribute, setDraggingAttribute] = useState(null);
    const [editingPropNameId, setEditingPropNameId] = useState(null);
    const [tempPropName, setTempPropName] = useState('');
    const [tempPropNameEn, setTempPropNameEn] = useState('');
    const [tempPropNameKu, setTempPropNameKu] = useState('');
    const [addingAttributeToPropId, setAddingAttributeToPropId] = useState(null);
    const [newAttributeValue, setNewAttributeValue] = useState('');
    const [newAttributeValueEn, setNewAttributeValueEn] = useState('');
    const [newAttributeValueKu, setNewAttributeValueKu] = useState('');
    const [newAttributeSlug, setNewAttributeSlug] = useState('');
    const [newAttributeDisplay, setNewAttributeDisplay] = useState('#000000');

    // استخدام Ref لتخزين القيم لحظياً لتجنب مشكلة (Stale State) عند الضغط السريع على Enter
    const inputRefs = useRef({
        editAttrValue: '',
        editAttrValueEn: '',
        editAttrValueKu: '',
        editAttrSlug: '',
        editAttrDisplay: '',
        tempPropName: '',
        tempPropNameEn: '',
        tempPropNameKu: '',
        newAttributeValue: '',
        newAttributeValueEn: '',
        newAttributeValueKu: '',
        newAttributeSlug: '',
        newAttributeDisplay: '#000000',
    });
    const newAttrFormRef = useRef({});

    const dragItem = useRef(null);
    const dragOverItem = useRef(null);

    useEffect(() => {
        fetchProperties();
    }, []);

    const fetchProperties = async () => {
        try {
            const res = await fetch('/api/properties');
            const data = await res.json();
            
            // التحقق من أن البيانات المستلمة هي مصفوفة لتفادي خطأ is not iterable
            const propsArray = Array.isArray(data) ? data : (data.properties || data.results || []);
            setProperties(propsArray);
        } catch (error) {
            console.error('Error fetching properties:', error);
            setProperties([]); // ضمان بقائها مصفوفة في حال حدوث خطأ في الاتصال
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const url = isEditing ? `/api/properties/${formData.id}` : '/api/properties';
        const method = isEditing ? 'PUT' : 'POST';

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            await fetch(url, {
                method: method,
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(formData)
            });
            
            if (!isEditing) {
                setFormData({ id: null, name: '', slug: '', type: 'text' });
            }
            fetchProperties();
            if (isEditing) alert('تم تحديث السمة بنجاح');
        } catch (error) {
            console.error('Error adding property:', error);
        }
    };

    const handleAddAttribute = async (propertyId) => {
        const stateObj = newAttrFormRef.current[propertyId] || {};
        const valueToAdd = stateObj.name || newAttrName[propertyId];
        const valueEnToAdd = stateObj.value_en || newAttrValueEn[propertyId] || null;
        const valueKuToAdd = stateObj.value_ku || newAttrValueKu[propertyId] || null;
        if (!valueToAdd || !valueToAdd.trim()) return;

        const prop = properties.find(p => p.id === propertyId);
        if (prop && prop.attributes.some(attr => attr.value.toLowerCase() === valueToAdd.trim().toLowerCase())) {
            alert('هذه القيمة موجودة بالفعل لهذه السمة!');
            return;
        }

        let displayVal = stateObj.display || newAttrDisplay[propertyId];
        if (!displayVal && prop.type === 'color') {
            displayVal = '#000000';
        }

        const slug = stateObj.slug || newAttrSlug[propertyId] || generateSlug(valueToAdd);

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const res = await fetch(`/api/properties/${propertyId}/attributes`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ value: valueToAdd, value_en: valueEnToAdd, value_ku: valueKuToAdd, slug: slug, display_value: displayVal })
            });
            if (!res.ok) {
                const errData = await res.json();
                alert('حدث خطأ أثناء إضافة القيمة: ' + (errData.message || errData.error || 'خطأ غير معروف'));
                return;
            }
            setNewAttrName(prev => ({ ...prev, [propertyId]: '' }));
            setNewAttrValueEn(prev => ({ ...prev, [propertyId]: '' }));
            setNewAttrValueKu(prev => ({ ...prev, [propertyId]: '' }));
            setNewAttrSlug(prev => ({ ...prev, [propertyId]: '' }));
            setNewAttrDisplay(prev => ({ ...prev, [propertyId]: '' }));
            newAttrFormRef.current[propertyId] = { name: '', value_en: '', value_ku: '', slug: '', display: '' };
            fetchProperties();
        } catch (error) {
            console.error('Error adding attribute:', error);
            alert('حدث خطأ في الاتصال بالخادم');
        }
    };
    
    const handleDeleteProperty = async (id) => {
        if (!window.confirm('هل أنت متأكد من حذف هذه السمة؟ سيتم حذف جميع القيم المرتبطة بها.')) return;
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            await fetch(`/api/properties/${id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
            fetchProperties();
            if (isEditing && formData.id === id) {
                resetForm();
            }
        } catch (error) {
            console.error('Error deleting property:', error);
        }
    };

    const handleDeleteAttribute = async (attributeId) => {
        // البحث عن السمة للتحقق من استخدامها
        let attribute = null;
        for (const prop of properties) {
            const found = prop.attributes.find(a => a.id === attributeId);
            if (found) {
                attribute = found;
                break;
            }
        }

        if (attribute && attribute.usage_count > 0) {
            alert(`لا يمكن حذف هذه القيمة لأنها مستخدمة في ${attribute.usage_count} منتج/منتجات.`);
            return;
        }

        if (!window.confirm('هل أنت متأكد من حذف هذه السمة؟')) return;
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            await fetch(`/api/properties/attributes/${attributeId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
            fetchProperties();
        } catch (error) {
            console.error('Error deleting attribute:', error);
        }
    };

    const handleEdit = (prop) => {
        setFormData({
            id: prop.id,
            name: prop.name,
            name_en: prop.name_en || '',
            name_ku: prop.name_ku || '',
            slug: prop.slug || '',
            type: prop.type
        });
        setIsEditing(true);
        setActiveLang('ar');
        window.scrollTo(0, 0);
    };

    const resetForm = () => {
        setFormData({ id: null, name: '', name_en: '', name_ku: '', slug: '', type: 'text' });
        setIsEditing(false);
        setActiveLang('ar');
    };

    const sortedProperties = [...properties].sort((a, b) => {
        if (sortConfig.key) {
            let aValue = a[sortConfig.key] || '';
            let bValue = b[sortConfig.key] || '';
            
            if (typeof aValue === 'string') aValue = aValue.toLowerCase();
            if (typeof bValue === 'string') bValue = bValue.toLowerCase();

            if (aValue < bValue) {
                return sortConfig.direction === 'ascending' ? -1 : 1;
            }
            if (aValue > bValue) {
                return sortConfig.direction === 'ascending' ? 1 : -1;
            }
        }
        return 0;
    });

    const requestSort = (key) => {
        let direction = 'ascending';
        if (sortConfig.key === key && sortConfig.direction === 'ascending') {
            direction = 'descending';
        }
        setSortConfig({ key, direction });
    };

    const getSortIndicator = (name) => {
        if (sortConfig.key !== name) return <FontAwesomeIcon icon={faSort} style={{opacity: 0.3, marginLeft: '5px'}} />;
        if (sortConfig.direction === 'ascending') return <FontAwesomeIcon icon={faSortUp} style={{marginLeft: '5px'}} />;
        return <FontAwesomeIcon icon={faSortDown} style={{marginLeft: '5px'}} />;
    };

    const moveProperty = async (index, direction) => {
        const newProperties = [...properties];
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        
        if (targetIndex < 0 || targetIndex >= newProperties.length) return;

        // تبديل العناصر
        [newProperties[index], newProperties[targetIndex]] = [newProperties[targetIndex], newProperties[index]];
        
        // تحديث الحالة فوراً
        setProperties(newProperties);

        // إرسال الترتيب الجديد للخادم
        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const updates = newProperties.map((prop, idx) => ({ id: prop.id, sort_order: idx }));
        try {
            await fetch('/api/properties/reorder', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ items: updates })
            });
        } catch (error) {
            console.error('Error reordering:', error);
            fetchProperties(); // تراجع في حالة الخطأ
        }
    };

    // دوال السحب والإفلات للقيم
    const handleDragStart = (e, propertyId, index) => {
        dragItem.current = { type: 'ATTRIBUTE', propertyId, index };
        setDraggingAttribute({ propertyId, index });
        e.dataTransfer.effectAllowed = "move";
        e.stopPropagation(); // منع سحب الصف عند سحب القيمة
    };

    const handleDragEnter = (e, propertyId, index) => {
        // السماح بالترتيب فقط داخل نفس السمة (الخاصية)
        if (dragItem.current && dragItem.current.type === 'ATTRIBUTE' && dragItem.current.propertyId === propertyId) {
            dragOverItem.current = { propertyId, index };
        }
    };

    const handleDragEnd = async () => {
        setDraggingAttribute(null);
        if (!dragItem.current || !dragOverItem.current || dragItem.current.type !== 'ATTRIBUTE') {
            dragItem.current = null;
            dragOverItem.current = null;
            return;
        }

        const { propertyId, index: dragIndex } = dragItem.current;
        const { index: dropIndex } = dragOverItem.current;

        if (dragIndex === dropIndex) return;

        const propIndex = properties.findIndex(p => p.id === propertyId);
        if (propIndex === -1) return;

        const newProperties = [...properties];
        // يجب إنشاء كائن جديد للسمة قبل تعديل مصفوفة القيم داخلها
        newProperties[propIndex] = { ...newProperties[propIndex] };
        const attributes = [...newProperties[propIndex].attributes];
        
        const draggedAttr = attributes[dragIndex];
        attributes.splice(dragIndex, 1);
        attributes.splice(dropIndex, 0, draggedAttr);

        newProperties[propIndex].attributes = attributes;
        setProperties(newProperties);

        dragItem.current = null;
        dragOverItem.current = null;

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const updates = attributes.map((attr, idx) => ({ id: attr.id, sort_order: idx }));
        try {
            await fetch('/api/properties/attributes/reorder', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ items: updates })
            });
        } catch (error) { console.error(error); fetchProperties(); }
    };

    // دوال السحب والإفلات للسمات (الصفوف)
    const handlePropDragStart = (e, index) => {
        dragItem.current = { type: 'PROPERTY', index };
        e.dataTransfer.effectAllowed = "move";
    };

    const handlePropDragEnter = (e, index) => {
        if (dragItem.current && dragItem.current.type === 'PROPERTY') {
            dragOverItem.current = { index };
        }
    };

    const handlePropDragEnd = async () => {
        if (!dragItem.current || !dragOverItem.current || dragItem.current.type !== 'PROPERTY') {
            dragItem.current = null;
            dragOverItem.current = null;
            return;
        }

        const dragIndex = dragItem.current.index;
        const dropIndex = dragOverItem.current.index;

        if (dragIndex === dropIndex) {
            dragItem.current = null;
            dragOverItem.current = null;
            return;
        }

        const newProperties = [...properties];
        const draggedProp = newProperties[dragIndex];
        newProperties.splice(dragIndex, 1);
        newProperties.splice(dropIndex, 0, draggedProp);

        setProperties(newProperties);
        dragItem.current = null;
        dragOverItem.current = null;

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        const updates = newProperties.map((prop, idx) => ({ id: prop.id, sort_order: idx }));
        try {
            await fetch('/api/properties/reorder', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ items: updates })
            });
        } catch (error) { console.error(error); fetchProperties(); }
    };

    const startEditingAttribute = (attr) => {
        setEditingAttributeId(attr.id);
        setEditAttrValue(attr.value);
        setEditAttrValueEn(attr.value_en || '');
        setEditAttrValueKu(attr.value_ku || '');
        setEditAttrSlug(attr.slug || '');
        setEditAttrDisplay(attr.display_value || '#000000');
        inputRefs.current.editAttrValue = attr.value;
        inputRefs.current.editAttrValueEn = attr.value_en || '';
        inputRefs.current.editAttrValueKu = attr.value_ku || '';
        inputRefs.current.editAttrSlug = attr.slug || '';
        inputRefs.current.editAttrDisplay = attr.display_value || '#000000';
    };

    const cancelEditingAttribute = () => {
        setEditingAttributeId(null);
        setEditAttrValue('');
        setEditAttrValueEn('');
        setEditAttrValueKu('');
        setEditAttrSlug('');
        setEditAttrDisplay('');
    };

    const saveAttribute = async (id) => {
        const val = inputRefs.current.editAttrValue;
        const valEn = inputRefs.current.editAttrValueEn || null;
        const valKu = inputRefs.current.editAttrValueKu || null;
        const slug = inputRefs.current.editAttrSlug || generateSlug(val);
        const display = inputRefs.current.editAttrDisplay;

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch(`/api/properties/attributes/${id}`, {
                method: 'PUT',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ value: val, value_en: valEn, value_ku: valKu, slug: slug, display_value: display })
            });
            if (!res.ok) {
                const data = await res.json();
                alert('فشل التحديث: ' + (data.message || data.error || ''));
                return;
            }
            setEditingAttributeId(null);
            fetchProperties();
        } catch (error) {
            console.error('Error updating attribute:', error);
            alert('حدث خطأ في الاتصال بالخادم');
        }
    };

    const startEditingPropName = (prop) => {
        setEditingPropNameId(prop.id);
        setTempPropName(prop.name);
        setTempPropNameEn(prop.name_en || '');
        setTempPropNameKu(prop.name_ku || '');
        inputRefs.current.tempPropName = prop.name;
        inputRefs.current.tempPropNameEn = prop.name_en || '';
        inputRefs.current.tempPropNameKu = prop.name_ku || '';
    };

    const cancelEditingPropName = () => {
        setEditingPropNameId(null);
        setTempPropName('');
        setTempPropNameEn('');
        setTempPropNameKu('');
    };

    const savePropName = async (id) => {
        const finalName = inputRefs.current.tempPropName;
        const finalNameEn = inputRefs.current.tempPropNameEn || null;
        const finalNameKu = inputRefs.current.tempPropNameKu || null;
        const prop = properties.find(p => p.id === id);
        if (!prop || !finalName.trim()) return;

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');
        try {
            const res = await fetch(`/api/properties/${id}`, {
                method: 'PUT',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ name: finalName, name_en: finalNameEn, name_ku: finalNameKu, slug: prop.slug, type: prop.type })
            });
            if (!res.ok) {
                const data = await res.json();
                alert('فشل التحديث: ' + (data.message || data.error || ''));
                return;
            }
            setEditingPropNameId(null);
            fetchProperties();
        } catch (error) {
            console.error('Error updating property name:', error);
            alert('حدث خطأ في الاتصال بالخادم');
        }
    };

    const startAddingAttribute = (propId) => {
        setAddingAttributeToPropId(propId);
        setNewAttributeValue('');
        setNewAttributeValueEn('');
        setNewAttributeValueKu('');
        setNewAttributeSlug('');
        setNewAttributeDisplay('#000000');
        inputRefs.current.newAttributeValue = '';
        inputRefs.current.newAttributeValueEn = '';
        inputRefs.current.newAttributeValueKu = '';
        inputRefs.current.newAttributeSlug = '';
        inputRefs.current.newAttributeDisplay = '#000000';
    };

    const cancelAddingAttribute = () => {
        setAddingAttributeToPropId(null);
        setNewAttributeValue('');
        setNewAttributeValueEn('');
        setNewAttributeValueKu('');
        setNewAttributeSlug('');
    };

    const saveNewAttribute = async (propertyId) => {
        const val = inputRefs.current.newAttributeValue;
        const valEn = inputRefs.current.newAttributeValueEn || null;
        const valKu = inputRefs.current.newAttributeValueKu || null;
        const slug = inputRefs.current.newAttributeSlug || generateSlug(val);
        const display = inputRefs.current.newAttributeDisplay;

        if (!val.trim()) return;

        const prop = properties.find(p => p.id === propertyId);
        if (prop && prop.attributes.some(attr => attr.value.toLowerCase() === val.trim().toLowerCase())) {
            alert('هذه القيمة موجودة بالفعل لهذه السمة!');
            return;
        }

        const token = localStorage.getItem('admin_token') || sessionStorage.getItem('admin_token');

        try {
            const res = await fetch(`/api/properties/${propertyId}/attributes`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ value: val, value_en: valEn, value_ku: valKu, slug: slug, display_value: display })
            });
            if (!res.ok) {
                const errData = await res.json();
                alert('حدث خطأ أثناء إضافة القيمة: ' + (errData.message || errData.error || 'خطأ غير معروف'));
                return;
            }
            setAddingAttributeToPropId(null);
            setNewAttributeValue('');
            setNewAttributeSlug('');
            fetchProperties();
        } catch (error) {
            console.error('Error adding attribute:', error);
            alert('حدث خطأ في الاتصال بالخادم');
        }
    };

    const handleTranslateTopNewAttr = async (propId) => {
        const valAr = newAttrFormRef.current[propId]?.name || newAttrName[propId];
        if (!valAr) return;
        const toastId = toast.loading('جاري الترجمة... 🌐');
        try {
            const en = await autoTranslate(valAr, 'en');
            const ku = await autoTranslate(valAr, 'ku');
            setNewAttrValueEn(prev => ({ ...prev, [propId]: en }));
            setNewAttrValueKu(prev => ({ ...prev, [propId]: ku }));
            if (!newAttrFormRef.current[propId]) newAttrFormRef.current[propId] = { name: valAr, value_en: '', value_ku: '', slug: '', display: '' };
            newAttrFormRef.current[propId].value_en = en;
            newAttrFormRef.current[propId].value_ku = ku;
            toast.update(toastId, { render: 'تمت الترجمة ✅', type: "success", isLoading: false, autoClose: 2000 });
        } catch (error) {
            toast.update(toastId, { render: 'فشلت الترجمة ❌', type: "error", isLoading: false, autoClose: 2000 });
        }
    };

    const handleTranslateEditAttr = async () => {
        if (!editAttrValue) return;
        const toastId = toast.loading('جاري الترجمة... 🌐');
        try {
            const en = await autoTranslate(editAttrValue, 'en');
            const ku = await autoTranslate(editAttrValue, 'ku');
            setEditAttrValueEn(en);
            setEditAttrValueKu(ku);
            inputRefs.current.editAttrValueEn = en;
            inputRefs.current.editAttrValueKu = ku;
            toast.update(toastId, { render: 'تمت الترجمة ✅', type: "success", isLoading: false, autoClose: 2000 });
        } catch (error) {
            toast.update(toastId, { render: 'فشلت الترجمة ❌', type: "error", isLoading: false, autoClose: 2000 });
        }
    };

    const handleTranslateNewAttr = async () => {
        if (!newAttributeValue) return;
        const toastId = toast.loading('جاري الترجمة... 🌐');
        try {
            const en = await autoTranslate(newAttributeValue, 'en');
            const ku = await autoTranslate(newAttributeValue, 'ku');
            setNewAttributeValueEn(en);
            setNewAttributeValueKu(ku);
            inputRefs.current.newAttributeValueEn = en;
            inputRefs.current.newAttributeValueKu = ku;
            toast.update(toastId, { render: 'تمت الترجمة ✅', type: "success", isLoading: false, autoClose: 2000 });
        } catch (error) {
            toast.update(toastId, { render: 'فشلت الترجمة ❌', type: "error", isLoading: false, autoClose: 2000 });
        }
    };

    const handleTranslateEditPropName = async () => {
        if (!tempPropName) return;
        const toastId = toast.loading('جاري الترجمة... 🌐');
        try {
            const en = await autoTranslate(tempPropName, 'en');
            const ku = await autoTranslate(tempPropName, 'ku');
            setTempPropNameEn(en);
            setTempPropNameKu(ku);
            inputRefs.current.tempPropNameEn = en;
            inputRefs.current.tempPropNameKu = ku;
            toast.update(toastId, { render: 'تمت الترجمة ✅', type: "success", isLoading: false, autoClose: 2000 });
        } catch (error) {
            toast.update(toastId, { render: 'فشلت الترجمة ❌', type: "error", isLoading: false, autoClose: 2000 });
        }
    };

    const handleAutoTranslate = async () => {
        setIsTranslating(true);
        const toastId = toast.loading('جاري الترجمة التلقائية... 🌐');
        try {
            const updates = { ...formData };
            if (updates.name) {
                if (!updates.name_en) updates.name_en = await autoTranslate(updates.name, 'en');
                if (!updates.name_ku) updates.name_ku = await autoTranslate(updates.name, 'ku');
            }
            setFormData(updates);
            toast.update(toastId, { render: 'تمت الترجمة بنجاح ✅', type: "success", isLoading: false, autoClose: 3000 });
        } catch (error) {
            toast.update(toastId, { render: 'فشلت الترجمة، يرجى المحاولة لاحقاً ❌', type: "error", isLoading: false, autoClose: 3000 });
        } finally {
            setIsTranslating(false);
        }
    };

    if (loading) return <div className="container">جاري التحميل...</div>;

    return (
        <div className="container properties-page">
            <h1>إدارة السمات (Attributes)</h1>

            <div className="add-property-section">
                <h2>{isEditing ? 'تعديل السمة' : 'إضافة سمة جديدة'}</h2>
                <form onSubmit={handleSubmit} className="property-form">
                    <div className="tabs-container" style={{ marginBottom: '25px', justifyContent: 'center' }}>
                        <button type="button" onClick={() => setActiveLang('ar')} className={`tab-btn ${activeLang === 'ar' ? 'active' : ''}`}>العربية (الافتراضية)</button>
                        <button type="button" onClick={() => setActiveLang('en')} className={`tab-btn ${activeLang === 'en' ? 'active' : ''}`} dir="ltr">English</button>
                        <button type="button" onClick={() => setActiveLang('ku')} className={`tab-btn ${activeLang === 'ku' ? 'active' : ''}`}>كوردی</button>
                        <button type="button" onClick={handleAutoTranslate} disabled={isTranslating} className="tab-btn" style={{backgroundColor: 'var(--primary-color)', color: 'white', marginRight: 'auto'}}>
                            <FontAwesomeIcon icon={faMagic} /> {isTranslating ? 'ترجمة...' : 'ترجمة تلقائية 🌐'}
                        </button>
                    </div>
                    <div style={{ display: 'flex', gap: '15px', width: '100%', justifyContent: 'center', flexWrap: 'wrap' }}>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label>الاسم (مثال: المقاس، اللون) {activeLang === 'en' ? '(English)' : activeLang === 'ku' ? '(كوردی)' : ''}</label>
                            {activeLang === 'ar' && <input type="text" value={formData.name} onChange={(e) => {
                                const newVal = e.target.value;
                                setFormData(prev => {
                                    const updated = { ...prev, name: newVal };
                                    if (!prev.slug || prev.slug === generateSlug(prev.name)) {
                                        updated.slug = generateSlug(newVal);
                                    }
                                    return updated;
                                });
                            }} required />}
                            {activeLang === 'en' && <input type="text" value={formData.name_en} onChange={(e) => setFormData({...formData, name_en: e.target.value})} dir="ltr" />}
                            {activeLang === 'ku' && <input type="text" value={formData.name_ku} onChange={(e) => setFormData({...formData, name_ku: e.target.value})} />}
                        </div>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label>الاسم اللطيف (Slug) - اختياري</label>
                            <input type="text" value={formData.slug} onChange={(e) => setFormData({...formData, slug: e.target.value})} placeholder="مثال: size, color" />
                        </div>
                        <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
                            <label>نوع الإدخال</label>
                            <select value={formData.type} onChange={(e) => setFormData({...formData, type: e.target.value})}>
                                <option value="text">نص (Text)</option>
                                <option value="color">لون (Color)</option>
                            </select>
                        </div>
                    </div>
                    <div className="form-actions" style={{display: 'flex', gap: '10px', width: '100%', justifyContent: 'center', marginTop: '10px'}}>
                        <button type="submit" className="submit-button" style={{width: 'auto', minWidth: '120px'}}>{isEditing ? 'تحديث' : 'إضافة'}</button>
                        {isEditing && <button type="button" onClick={resetForm} className="action-button delete">إلغاء</button>}
                    </div>
                </form>

                {isEditing && (
                    <div className="attributes-management" style={{marginTop: '20px', borderTop: '1px dashed #ccc', paddingTop: '20px', width: '100%'}}>
                        <h3>إدارة القيم لـ: {formData.name}</h3>
                        <div className="add-attribute-form" style={{justifyContent: 'center'}}>
                            <input 
                                type="text" 
                                placeholder="قيمة السمة (عربي)" 
                                value={newAttrName[formData.id] || ''}
                                onChange={(e) => { 
                                    if (!newAttrFormRef.current[formData.id]) newAttrFormRef.current[formData.id] = { name: '', value_en: '', value_ku: '', slug: '', display: '' };
                                    const oldVal = newAttrFormRef.current[formData.id].name || '';
                                    const newVal = e.target.value;
                                    setNewAttrName(prev => ({ ...prev, [formData.id]: newVal }));
                                    newAttrFormRef.current[formData.id].name = newVal;
                                    
                                    const currentSlug = newAttrFormRef.current[formData.id].slug || '';
                                    if (!currentSlug || currentSlug === generateSlug(oldVal)) {
                                        const generated = generateSlug(newVal);
                                        setNewAttrSlug(prev => ({ ...prev, [formData.id]: generated }));
                                        newAttrFormRef.current[formData.id].slug = generated;
                                    }
                                }}
                                onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); handleAddAttribute(formData.id); } }}
                            />
                            <input 
                                type="text" 
                                placeholder="القيمة (English)" 
                                value={newAttrValueEn[formData.id] || ''}
                                onChange={(e) => { 
                                    if (!newAttrFormRef.current[formData.id]) newAttrFormRef.current[formData.id] = { name: '', value_en: '', value_ku: '', slug: '', display: '' };
                                    setNewAttrValueEn(prev => ({ ...prev, [formData.id]: e.target.value }));
                                    newAttrFormRef.current[formData.id].value_en = e.target.value;
                                }}
                                dir="ltr"
                                onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); handleAddAttribute(formData.id); } }}
                            />
                            <input 
                                type="text" 
                                placeholder="القيمة (کوردی)" 
                                value={newAttrValueKu[formData.id] || ''}
                                onChange={(e) => { 
                                    if (!newAttrFormRef.current[formData.id]) newAttrFormRef.current[formData.id] = { name: '', value_en: '', value_ku: '', slug: '', display: '' };
                                    setNewAttrValueKu(prev => ({ ...prev, [formData.id]: e.target.value }));
                                    newAttrFormRef.current[formData.id].value_ku = e.target.value;
                                }}
                                onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); handleAddAttribute(formData.id); } }}
                            />
                            <input 
                                type="text" 
                                placeholder="الرابط (Slug)" 
                                value={newAttrSlug[formData.id] || ''}
                                onChange={(e) => {
                                    if (!newAttrFormRef.current[formData.id]) newAttrFormRef.current[formData.id] = { name: '', value_en: '', value_ku: '', slug: '', display: '' };
                                    setNewAttrSlug(prev => ({ ...prev, [formData.id]: e.target.value }));
                                    newAttrFormRef.current[formData.id].slug = e.target.value;
                                }}
                                style={{ direction: 'ltr', textAlign: 'left' }}
                            />
                            {formData.type === 'color' && (
                                <input 
                                    type="color" 
                                    value={newAttrDisplay[formData.id] || '#000000'}
                                    onChange={(e) => {
                                        if (!newAttrFormRef.current[formData.id]) newAttrFormRef.current[formData.id] = { name: '', value_en: '', value_ku: '', slug: '', display: '#000000' };
                                        setNewAttrDisplay(prev => ({ ...prev, [formData.id]: e.target.value }));
                                        newAttrFormRef.current[formData.id].display = e.target.value;
                                    }}
                                />
                            )}
                            <button type="button" onClick={() => handleTranslateTopNewAttr(formData.id)} className="action-button view small-button" title="ترجمة تلقائية"><FontAwesomeIcon icon={faMagic} /></button>
                            <button onClick={() => handleAddAttribute(formData.id)} className="action-button edit small-button">إضافة قيمة</button>
                        </div>
                    </div>
                )}
            </div>

            <div className="properties-list">
                <h2>قائمة السمات</h2>
            <div className="table-responsive">
                <table className="admin-product-table">
                    <thead>
                        <tr>
                            <th style={{width: '60px'}}>ترتيب</th>
                            <th onClick={() => requestSort('name')} style={{cursor: 'pointer', userSelect: 'none'}}>
                                الاسم {getSortIndicator('name')}
                            </th>
                            <th onClick={() => requestSort('slug')} style={{cursor: 'pointer', userSelect: 'none'}}>
                                Slug {getSortIndicator('slug')}
                            </th>
                            <th onClick={() => requestSort('type')} style={{cursor: 'pointer', userSelect: 'none'}}>
                                النوع {getSortIndicator('type')}
                            </th>
                            <th>القيم (Values)</th>
                            <th>إجراءات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {sortedProperties.map((prop, index) => (
                            <tr 
                                key={prop.id}
                                draggable={!sortConfig.key} // تفعيل السحب فقط إذا لم يكن هناك ترتيب بالأعمدة
                                onDragStart={(e) => handlePropDragStart(e, index)}
                                onDragEnter={(e) => handlePropDragEnter(e, index)}
                                onDragEnd={handlePropDragEnd}
                                onDragOver={(e) => e.preventDefault()}
                                style={{ cursor: sortConfig.key ? 'default' : 'grab' }}
                            >
                                <td>
                                    <div className="sort-controls-vertical">
                                        <button onClick={() => moveProperty(index, 'up')} disabled={index === 0 || sortConfig.key !== null} className="sort-btn">▲</button>
                                        <button onClick={() => moveProperty(index, 'down')} disabled={index === sortedProperties.length - 1 || sortConfig.key !== null} className="sort-btn">▼</button>
                                    </div>
                                </td>
                                <td>
                                    {editingPropNameId === prop.id ? (
                                        <div className="edit-attribute-inline" style={{display: 'flex', flexDirection: 'column', gap: '5px'}}>
                                            <div style={{display: 'flex', alignItems: 'center', gap: '5px'}}>
                                            <input 
                                                type="text" 
                                                placeholder="عربي"
                                                value={tempPropName} 
                                                onChange={(e) => setTempPropName(e.target.value)}
                                                style={{width: '120px', padding: '2px 5px', borderRadius: '4px', border: '1px solid #ccc'}}
                                                autoFocus
                                                onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); savePropName(prop.id); } if(e.key === 'Escape') cancelEditingPropName(); }}
                                            />
                                            <button onClick={() => savePropName(prop.id)} className="action-btn-icon edit" style={{width: '24px', height: '24px', fontSize: '0.8rem'}} data-tooltip="حفظ"><FontAwesomeIcon icon={faCheck} /></button>
                                            <button onClick={cancelEditingPropName} className="action-btn-icon delete" style={{width: '24px', height: '24px', fontSize: '0.8rem'}} data-tooltip="إلغاء"><FontAwesomeIcon icon={faTimes} /></button>
                                            </div>
                                            <div style={{display: 'flex', alignItems: 'center', gap: '5px'}}>
                                            <input 
                                                type="text" 
                                                placeholder="English"
                                                dir="ltr"
                                                value={tempPropNameEn} 
                                                onChange={(e) => {
                                                    setTempPropNameEn(e.target.value);
                                                    inputRefs.current.tempPropNameEn = e.target.value;
                                                }}
                                                style={{width: '120px', padding: '2px 5px', borderRadius: '4px', border: '1px solid #ccc'}}
                                                onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); savePropName(prop.id); } if(e.key === 'Escape') cancelEditingPropName(); }}
                                            />
                                            <input 
                                                type="text" 
                                                placeholder="کوردی"
                                                value={tempPropNameKu} 
                                                onChange={(e) => {
                                                    setTempPropNameKu(e.target.value);
                                                    inputRefs.current.tempPropNameKu = e.target.value;
                                                }}
                                                style={{width: '120px', padding: '2px 5px', borderRadius: '4px', border: '1px solid #ccc'}}
                                                onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); savePropName(prop.id); } if(e.key === 'Escape') cancelEditingPropName(); }}
                                            />
                                            <button onClick={handleTranslateEditPropName} className="action-btn-icon view" style={{width: '24px', height: '24px', fontSize: '0.8rem'}} data-tooltip="ترجمة تلقائية"><FontAwesomeIcon icon={faMagic} /></button>
                                            </div>
                                        </div>
                                    ) : (
                                        <strong onClick={() => startEditingPropName(prop)} style={{cursor: 'pointer', borderBottom: '1px dashed #ccc'}} title="اضغط للتعديل">{prop.name}</strong>
                                    )}
                                </td>
                                <td>{prop.slug || '-'}</td>
                                <td>{prop.type === 'color' ? 'لون' : 'نص'}</td>
                                <td>
                                    <div className="attributes-display" style={{justifyContent: 'flex-start', gap: '12px'}}>
                                {addingAttributeToPropId === prop.id && (
                                    <div className="attribute-item" style={{ border: '1px dashed var(--primary-color)', backgroundColor: '#fff', padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px', borderRadius: '8px' }}>
                                        <div style={{ display: 'flex', gap: '5px' }}>
                                            <input 
                                                type="text" 
                                                value={newAttributeValue} 
                                                onChange={(e) => { 
                                                    const oldVal = inputRefs.current.newAttributeValue;
                                                    const newVal = e.target.value;
                                                    setNewAttributeValue(newVal); 
                                                    inputRefs.current.newAttributeValue = newVal;
                                                    if (!inputRefs.current.newAttributeSlug || inputRefs.current.newAttributeSlug === generateSlug(oldVal)) {
                                                        const newSlug = generateSlug(newVal);
                                                        setNewAttributeSlug(newSlug); 
                                                        inputRefs.current.newAttributeSlug = newSlug;
                                                    }
                                                }}
                                                placeholder="عربي"
                                                style={{width: '80px', padding: '4px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.8rem'}}
                                                autoFocus
                                                onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); saveNewAttribute(prop.id); } if(e.key === 'Escape') cancelAddingAttribute(); }}
                                            />
                                            <input 
                                                type="text" 
                                                value={newAttributeValueEn} 
                                                onChange={(e) => { 
                                                    setNewAttributeValueEn(e.target.value); 
                                                    inputRefs.current.newAttributeValueEn = e.target.value;
                                                }}
                                                placeholder="English"
                                                dir="ltr"
                                                style={{width: '80px', padding: '4px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.8rem'}}
                                                onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); saveNewAttribute(prop.id); } if(e.key === 'Escape') cancelAddingAttribute(); }}
                                            />
                                            {prop.type === 'color' && <input type="color" value={newAttributeDisplay} onChange={(e) => {
                                                setNewAttributeDisplay(e.target.value);
                                                inputRefs.current.newAttributeDisplay = e.target.value;
                                            }} style={{width: '24px', height: '24px', padding: 0, border: 'none', cursor: 'pointer'}} onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); saveNewAttribute(prop.id); } if(e.key === 'Escape') cancelAddingAttribute(); }} />}
                                        </div>
                                        <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                                            <input 
                                                type="text" 
                                                value={newAttributeValueKu} 
                                                onChange={(e) => { 
                                                    setNewAttributeValueKu(e.target.value); 
                                                    inputRefs.current.newAttributeValueKu = e.target.value;
                                                }}
                                                placeholder="کوردی"
                                                style={{width: '80px', padding: '4px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.8rem'}}
                                                onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); saveNewAttribute(prop.id); } if(e.key === 'Escape') cancelAddingAttribute(); }}
                                            />
                                            <input type="text" value={newAttributeSlug} onChange={(e) => {
                                                setNewAttributeSlug(e.target.value);
                                                inputRefs.current.newAttributeSlug = e.target.value;
                                            }} placeholder="slug" style={{width: '80px', padding: '4px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.8rem', direction: 'ltr'}} onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); saveNewAttribute(prop.id); } if(e.key === 'Escape') cancelAddingAttribute(); }} />
                                            <button onClick={handleTranslateNewAttr} className="action-btn-icon view" style={{width: '24px', height: '24px', fontSize: '0.8rem', margin: '0 2px'}} data-tooltip="ترجمة تلقائية"><FontAwesomeIcon icon={faMagic} /></button>
                                            <button onClick={() => saveNewAttribute(prop.id)} className="action-btn-icon edit" style={{width: '24px', height: '24px', fontSize: '0.8rem', margin: '0 2px'}} data-tooltip="حفظ (Enter)"><FontAwesomeIcon icon={faCheck} /></button>
                                            <button onClick={cancelAddingAttribute} className="action-btn-icon delete" style={{width: '24px', height: '24px', fontSize: '0.8rem', margin: '0 2px'}} data-tooltip="إلغاء (Esc)"><FontAwesomeIcon icon={faTimes} /></button>
                                        </div>
                                    </div>
                                )}
                                {prop.attributes.map((attr, attrIdx) => (
                                    <div 
                                        key={attr.id} 
                                        className="attribute-item"
                                        draggable
                                        onDragStart={(e) => handleDragStart(e, prop.id, attrIdx)}
                                        onDragEnter={(e) => handleDragEnter(e, prop.id, attrIdx)}
                                        onDragEnd={handleDragEnd}
                                        onDragOver={(e) => e.preventDefault()}
                                        style={{ 
                                            cursor: 'grab',
                                            backgroundColor: draggingAttribute && draggingAttribute.propertyId === prop.id && draggingAttribute.index === attrIdx ? '#ffe082' : 'var(--bg-card)',
                                            borderColor: draggingAttribute && draggingAttribute.propertyId === prop.id && draggingAttribute.index === attrIdx ? 'var(--primary-color)' : 'var(--border-color)',
                                            display: 'flex', flexDirection: 'column', gap: '6px', padding: '10px 12px', borderRadius: '10px', boxShadow: '0 2px 5px rgba(0,0,0,0.04)',
                                            minWidth: '120px'
                                        }}
                                    >
                                        {editingAttributeId === attr.id ? (
                                            <div className="edit-attribute-inline" style={{display: 'flex', flexDirection: 'column', gap: '6px'}}>
                                                <div style={{ display: 'flex', gap: '5px' }}>
                                                    <input 
                                                        type="text" 
                                                        placeholder="عربي"
                                                        value={editAttrValue} 
                                                        onChange={(e) => { 
                                                            const oldVal = inputRefs.current.editAttrValue;
                                                            const newVal = e.target.value;
                                                            setEditAttrValue(newVal); 
                                                            inputRefs.current.editAttrValue = newVal;
                                                            if (!inputRefs.current.editAttrSlug || inputRefs.current.editAttrSlug === generateSlug(oldVal)) {
                                                                const newSlug = generateSlug(newVal);
                                                                setEditAttrSlug(newSlug); 
                                                                inputRefs.current.editAttrSlug = newSlug;
                                                            }
                                                        }}
                                                        style={{width: '90px', padding: '4px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.85rem'}}
                                                        autoFocus
                                                        onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); saveAttribute(attr.id); } if(e.key === 'Escape') cancelEditingAttribute(); }}
                                                    />
                                                    <input 
                                                        type="text" 
                                                        placeholder="English"
                                                        dir="ltr"
                                                        value={editAttrValueEn} 
                                                        onChange={(e) => { 
                                                            setEditAttrValueEn(e.target.value); 
                                                            inputRefs.current.editAttrValueEn = e.target.value;
                                                        }}
                                                        style={{width: '90px', padding: '4px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.85rem'}}
                                                        onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); saveAttribute(attr.id); } if(e.key === 'Escape') cancelEditingAttribute(); }}
                                                    />
                                                    {prop.type === 'color' && <input type="color" value={editAttrDisplay} onChange={(e) => {
                                                        setEditAttrDisplay(e.target.value);
                                                        inputRefs.current.editAttrDisplay = e.target.value;
                                                    }} style={{width: '24px', height: '24px', padding: 0, border: 'none', cursor: 'pointer'}} onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); saveAttribute(attr.id); } if(e.key === 'Escape') cancelEditingAttribute(); }} />}
                                                </div>
                                                <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                                                    <input 
                                                        type="text" 
                                                        placeholder="کوردی"
                                                        value={editAttrValueKu} 
                                                        onChange={(e) => { 
                                                            setEditAttrValueKu(e.target.value); 
                                                            inputRefs.current.editAttrValueKu = e.target.value;
                                                        }}
                                                        style={{width: '90px', padding: '4px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.85rem'}}
                                                        onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); saveAttribute(attr.id); } if(e.key === 'Escape') cancelEditingAttribute(); }}
                                                    />
                                                    <input type="text" value={editAttrSlug} onChange={(e) => {
                                                        setEditAttrSlug(e.target.value);
                                                        inputRefs.current.editAttrSlug = e.target.value;
                                                    }} placeholder="slug" style={{width: '90px', padding: '4px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.8rem', direction: 'ltr'}} onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); saveAttribute(attr.id); } if(e.key === 'Escape') cancelEditingAttribute(); }} />
                                                    <button onClick={handleTranslateEditAttr} className="action-btn-icon view" style={{width: '24px', height: '24px', fontSize: '0.8rem'}} data-tooltip="ترجمة تلقائية"><FontAwesomeIcon icon={faMagic} /></button>
                                                    <button onClick={() => saveAttribute(attr.id)} className="action-btn-icon edit" style={{width: '24px', height: '24px', fontSize: '0.8rem'}} data-tooltip="حفظ"><FontAwesomeIcon icon={faCheck} /></button>
                                                    <button onClick={cancelEditingAttribute} className="action-btn-icon delete" style={{width: '24px', height: '24px', fontSize: '0.8rem'}} data-tooltip="إلغاء"><FontAwesomeIcon icon={faTimes} /></button>
                                                </div>
                                            </div>
                                        ) : (
                                            <>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        {prop.type === 'color' && <span className="color-circle" style={{ backgroundColor: attr.display_value, width: '18px', height: '18px' }}></span>}
                                                        {prop.type === 'text' && <span className="size-icon" style={{ width: '22px', height: '22px', fontSize: '0.75rem' }}>{attr.value.substring(0,2)}</span>}
                                                        <strong style={{ fontSize: '0.95rem', color: 'var(--text-main)' }}>{attr.value}</strong>
                                                    </div>
                                                    <div style={{ display: 'flex' }}>
                                                        {isEditing && formData.id === prop.id && (
                                                            <>
                                                                <button onClick={() => startEditingAttribute(attr)} className="action-btn-icon edit" style={{width: '22px', height: '22px', fontSize: '0.7rem', margin: '0 2px'}} data-tooltip="تعديل"><FontAwesomeIcon icon={faPen} /></button>
                                                                <button className="action-btn-icon delete" style={{width: '22px', height: '22px', fontSize: '0.7rem', margin: '0 2px'}} onClick={() => handleDeleteAttribute(attr.id)} data-tooltip="حذف"><FontAwesomeIcon icon={faTrash} /></button>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px' }}>
                                                    <span style={{ fontSize: '0.75rem', color: '#888', direction: 'ltr', background: 'var(--hover-bg)', padding: '2px 6px', borderRadius: '4px', letterSpacing: '0.5px' }}>/{attr.slug || 'slug'}</span>
                                                    {attr.usage_count > 0 && (
                                                        <Link to={`/kida-secure-panel/products?attribute_id=${attr.id}`} style={{fontSize: '0.7rem', color: 'var(--primary-color)', textDecoration: 'none', fontWeight: 'bold'}} title="عرض المنتجات">
                                                            {attr.usage_count} 📦
                                                        </Link>
                                                    )}
                                                </div>
                                            </>
                                        )}
                                    </div>
                                ))}
                                    </div>
                                </td>
                                <td>
                                    <button onClick={() => startAddingAttribute(prop.id)} className="action-btn-icon duplicate" data-tooltip="إضافة قيمة (Enter للحفظ)"><FontAwesomeIcon icon={faPlus} /></button>
                                    <button onClick={() => handleEdit(prop)} className="action-btn-icon edit" data-tooltip="تعديل"><FontAwesomeIcon icon={faEdit} /></button>
                                    <button onClick={() => handleDeleteProperty(prop.id)} className="action-btn-icon delete" data-tooltip="حذف"><FontAwesomeIcon icon={faTrash} /></button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            </div>
        </div>
    );
};

export default PropertiesPage;