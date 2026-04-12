// 🌟 全域前端路由守衛：在畫面渲染前攔截未登入的使用者
// 此腳本必須放在 HTML 的 <head> 中優先執行
if (!localStorage.getItem("user_id") && !sessionStorage.getItem("userData")) {
    alert("您尚未登入或登入已過期，請先登入！");
    window.location.replace("login.html");
}