window.onload = function(){ window.print(); };
window.onafterprint = function(){ if (window !== window.top) { try { window.frameElement && window.frameElement.remove(); } catch (e) {} } };