# 佇列 (Queue) 實作與應用

## 1. 什麼是佇列？

佇列（Queue）是一種資料結構，它的運作方式就像我們在排隊時的情形。我們在超市排隊結帳，第一個進來排隊的人是第一個被服務的人，最後進來的則是最後被服務的。這種排隊的方式稱為「先進先出」（FIFO，First In First Out）。

## 2. 生活化的比喻

想像一下，你在學校的午餐時間，學生們在食堂排隊領餐。第一個到達食堂的學生，會首先得到食物；而最後到的學生，則需要等前面的同學取完餐才能得到食物。這就是佇列的運作原理。

## 3. 佇列的基本操作

佇列有幾個基本的操作：

1. **入佇列（Enqueue）**：將一個元素放入佇列的末尾。
2. **出佇列（Dequeue）**：從佇列的前端取出一個元素。
3. **查看佇列前端元素（Front）**：查看佇列中最前面的一個元素，但不移除它。
4. **檢查佇列是否為空（IsEmpty）**：確認佇列中是否還有元素。

## 4. C 語言佇列實作範例

以下是用 C 語言實作佇列的簡單範例：

```c
#include <stdio.h>
#include <stdlib.h>

#define MAX 5  // 定義佇列的最大大小

typedef struct {
    int items[MAX];
    int front;
    int rear;
} Queue;

// 初始化佇列
void initQueue(Queue* q) {
    q->front = -1;
    q->rear = -1;
}

// 判斷佇列是否為空
int isEmpty(Queue* q) {
    return q->front == -1;
}

// 判斷佇列是否已滿
int isFull(Queue* q) {
    return q->rear == MAX - 1;
}

// 入佇列
void enqueue(Queue* q, int value) {
    if (isFull(q)) {
        printf("佇列已滿，無法加入 %d\n", value);
        return;
    }
    if (isEmpty(q)) {
        q->front = 0;  // 如果是第一次入佇列，更新 front
    }
    q->rear++;
    q->items[q->rear] = value;
    printf("已加入 %d 到佇列\n", value);
}

// 出佇列
int dequeue(Queue* q) {
    if (isEmpty(q)) {
        printf("佇列為空，無法出佇列\n");
        return -1; // 返回一個錯誤值
    }
    int item = q->items[q->front];
    
    if (q->front >= q->rear) {
        // 如果出佇列後佇列為空，重置佇列
        q->front = q->rear = -1;
    } else {
        q->front++;
    }
    
    return item;
}

// 主程式
int main() {
    Queue q;
    initQueue(&q);

    enqueue(&q, 10);
    enqueue(&q, 20);
    enqueue(&q, 30);
    enqueue(&q, 40);
    enqueue(&q, 50);
    enqueue(&q, 60);  // 測試佇列已滿情況

    while (!isEmpty(&q)) {
        printf("出佇列: %d\n", dequeue(&q));
    }

    dequeue(&q);  // 測試佇列為空情況

    return 0;
}
```

## 5. 常見錯誤提醒

1. **未初始化佇列**：在使用佇列之前，一定要先呼叫初始化函式，否則會造成未定義的行為。
   
2. **未檢查佇列是否為空或已滿**：在進行入佇列或出佇列操作時，應該檢查佇列的狀態，否則可能會造成程式崩潰或錯誤的結果。

3. **超出佇列範圍**：在進行入佇列時，若不檢查佇列是否已滿，可能會導致寫入超出陣列的範圍，造成程式錯誤。

佇列是一個非常實用的資料結構，許多應用場景都可以找到它的身影，例如：排隊系統、任務調度等。希望這篇文章能幫助你理解佇列的基本概念與實作！