import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null, isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    // التقاط خطأ تحميل الملفات مبكراً لمنع ظهور الشاشة الحمراء
    if (error && error.message && (error.message.includes('Failed to fetch dynamically imported module') || error.message.includes('Importing a module script failed'))) {
      return { hasError: true, isChunkError: true };
    }
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Uncaught error:", error, errorInfo);

    if (this.state.isChunkError) {
      // حماية من التحديث اللانهائي (Infinite Reload Loop) إذا فشل تحميل الملف بشكل مستمر
      const lastReload = sessionStorage.getItem('chunk_error_reload');
      const now = Date.now();
      
      if (!lastReload || (now - parseInt(lastReload, 10)) > 5000) {
        sessionStorage.setItem('chunk_error_reload', now.toString());
        window.location.reload(); // تحديث الصفحة مرة واحدة فقط
        return;
      }
      // إذا فشل التحديث مرة أخرى خلال 5 ثوانٍ، لا تفعل شيئاً واترك رسالة الخطأ تظهر للمستخدم ليحدثها يدوياً
    }

    this.setState({ error, errorInfo });
  }

  render() {
    // عرض شاشة تحميل لطيفة بدلاً من الخطأ الأحمر أثناء التحديث التلقائي
    if (this.state.isChunkError) {
      return (
        <div style={{ padding: '50px', textAlign: 'center', direction: document.documentElement.dir || 'rtl', fontFamily: 'sans-serif', color: 'var(--primary-color)' }}>
            <h2>جاري تحديث المتجر لآخر نسخة... 🔄</h2>
            <p style={{ color: 'var(--text-secondary)' }}>إذا استمرت هذه الشاشة لفترة طويلة، يرجى الضغط على الزر أدناه.</p>
            <button 
                onClick={() => { sessionStorage.removeItem('chunk_error_reload'); window.location.reload(); }} 
                style={{ marginTop: '15px', padding: '10px 20px', fontSize: '1rem', backgroundColor: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer' }}
            >
                تحديث الصفحة يدوياً
            </button>
        </div>
      );
    }

    if (this.state.hasError) {
      return (
        <div style={{ padding: '20px', textAlign: 'center', direction: document.documentElement.dir || 'rtl', fontFamily: 'sans-serif' }}>
          <h1 style={{ color: '#e74c3c' }}>عذراً، حدث خطأ غير متوقع.</h1>
          <p>يرجى التحقق من التفاصيل أدناه لمعرفة السبب:</p>
          <div style={{ 
            textAlign: 'left', 
            direction: 'ltr', 
            backgroundColor: '#f8f9fa', 
            padding: '15px', 
            borderRadius: '8px', 
            overflow: 'auto',
            maxHeight: '400px',
            border: '1px solid #ddd',
            margin: '20px auto',
            maxWidth: '800px'
          }}>
            <h3 style={{ marginTop: 0 }}>Error Details:</h3>
            <pre style={{ color: '#c0392b', whiteSpace: 'pre-wrap' }}>{this.state.error && this.state.error.toString()}</pre>
            <h4 style={{ marginTop: '10px' }}>Component Stack:</h4>
            <pre style={{ fontSize: '0.85rem', whiteSpace: 'pre-wrap' }}>{this.state.errorInfo && this.state.errorInfo.componentStack}</pre>
          </div>
          <button 
            onClick={() => window.location.reload()} 
            style={{ 
              marginTop: '20px', 
              padding: '10px 20px', 
              fontSize: '1rem', 
              backgroundColor: '#3498db', 
              color: 'white', 
              border: 'none', 
              borderRadius: '5px',
              cursor: 'pointer'
            }}
          >
            إعادة تحميل الصفحة
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
