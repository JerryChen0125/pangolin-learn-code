# 堆疊 (Stack) 實作與應用

## 什麼是堆疊？

堆疊是一種資料結構，這個結構的特點是「後進先出」（Last In, First Out，簡稱 LIFO）。這意味著最後放進堆疊的資料會最先被取出。你可以想像堆疊就像是餐廳裡的一疊盤子，最上面的盤子是最後放上去的，而當你要使用盤子時，必須最先取下最上面的那一個。

### 生活化比喻

想像一下，在家裡的桌子上有一疊書。你最新買的書會放在最上面。如果你想要讀書，必須先把最上面的書拿走，然後才能看到下面的書。這就是堆疊的運作方式。

## 堆疊的基本操作

堆疊有幾個基本的操作：

1. **壓入（Push）**：把一個資料放入堆疊。
2. **彈出（Pop）**：從堆疊取出最上面的資料。
3. **查看（Peek/Top）**：查看堆疊最上面的資料，但不取出它。
4. **檢查是否為空（IsEmpty）**：檢查堆疊是否沒有任何資料。

## C 語言實作範例

以下是一個簡單的堆疊實作範例，使用 C 語言來建立一個整數型別的堆疊：

```c
#include <stdio.h>
#include <stdlib.h>

#define MAX 100 // 堆疊的最大大小

typedef struct Stack {
    int items[MAX];
    int top;
} Stack;

// 初始化堆疊
void initStack(Stack* s) {
    s->top = -1; // -1 表示堆疊為空
}

// 判斷堆疊是否為空
int isEmpty(Stack* s) {
    return s->top == -1;
}

// 判斷堆疊是否滿
int isFull(Stack* s) {
    return s->top == MAX - 1;
}

// 壓入資料
void push(Stack* s, int item) {
    if (!isFull(s)) {
        s->items[++s->top] = item; // 將資料放入堆疊
    } else {
        printf("堆疊已滿，無法壓入資料！\n");
    }
}

// 彈出資料
int pop(Stack* s) {
    if (!isEmpty(s)) {
        return s->items[s->top--]; // 取出最上面的資料
    } else {
        printf("堆疊為空，無法彈出資料！\n");
        return -1; // 返回一個錯誤值
    }
}

// 查看最上面的資料
int peek(Stack* s) {
    if (!isEmpty(s)) {
        return s->items[s->top];
    } else {
        printf("堆疊為空，無法查看資料！\n");
        return -1; // 返回一個錯誤值
    }
}

int main() {
    Stack s;
    initStack(&s); // 初始化堆疊

    push(&s, 10);
    push(&s, 20);
    push(&s, 30);

    printf("最上面的資料是: %d\n", peek(&s)); // 查看最上面的資料
    printf("彈出資料: %d\n", pop(&s)); // 彈出資料
    printf("彈出資料: %d\n", pop(&s)); // 彈出資料
    printf("彈出資料: %d\n", pop(&s)); // 彈出資料
    printf("彈出資料: %d\n", pop(&s)); // 嘗試彈出資料

    return 0;
}
```

## 常見錯誤提醒

1. **堆疊溢出**：當你試圖壓入資料到已滿的堆疊時，會發生溢出。在程式中要注意檢查堆疊是否已滿，避免這種情況。
   
2. **堆疊空錯誤**：當你從空的堆疊中彈出資料時，會出現錯誤。一定要檢查堆疊是否為空，才能安全地取出資料。

3. **指標錯誤**：在使用結構時，務必小心指標的使用，確保正確地初始化堆疊的指標，否則可能會導致程式崩潰。

堆疊是一個非常有用的資料結構，廣泛應用於程式設計中，例如：函數呼叫的管理、表達式的計算等。希望這篇文章能幫助你理解堆疊的基本概念與實作！