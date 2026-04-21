// 🌟 全域前端路由守衛：在畫面渲染前攔截未登入的使用者
// 此腳本必須放在 HTML 的 <head> 中優先執行

// 取得目前所在頁面的檔名 (處理當路徑結尾沒有明確指定 html 的情況)
const currentPage = window.location.pathname.split("/").pop() || "index.html";
const allowedPages = ["index.html", "login.html", "register.html", "leaderboard.html", "resetpw.html"];

if (!allowedPages.includes(currentPage)) {
    if (!localStorage.getItem("user_id") && !sessionStorage.getItem("userData")) {
        alert("您尚未登入或登入已過期，請先登入！");
        window.location.replace("login.html");
    }
}