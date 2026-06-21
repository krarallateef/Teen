import Swal from 'sweetalert2';

// إنشاء نسخة مسبقة الإعداد (Mixin) تحمل هوية متجر كيدا
const KidaSwal = Swal.mixin({
  customClass: {
    confirmButton: 'submit-button',
    cancelButton: 'action-button delete',
    popup: 'swal2-popup'
  },
  buttonsStyling: false,
  reverseButtons: true // يضع زر التأكيد على اليمين ليتناسب مع اتجاه اللغة العربية (RTL)
});

export default KidaSwal;