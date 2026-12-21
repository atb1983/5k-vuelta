window.onload = function(){ setTimeout(function(){ window.print(); }, 200); };
window.onafterprint = function(){ window.close(); };