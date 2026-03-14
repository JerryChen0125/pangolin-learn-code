# 二元樹基礎：Binary Tree 節點與走訪

## 什麼是二元樹？

二元樹（Binary Tree）是一種數據結構，它就像是一棵樹，樹的每個節點最多只能有兩個子節點——一個左節點和一個右節點。這樣的結構在計算機科學中非常常見，特別是在儲存和管理數據時。

### 生活化的比喻

想像一下，你有一棵果樹，每個枝幹上可以結出兩種水果。這棵果樹的每個枝幹就是一個「節點」，而結出的水果就是這棵樹的「子節點」。你可以從根部的地方開始（這就是樹的「根節點」），不斷向下探索每一個枝幹和水果，這就是我們後面要介紹的走訪（Traversing）過程。

## 二元樹的基本結構

在 C 語言中，我們可以用結構體來表示一個二元樹的節點。以下是二元樹節點的基本定義：

```c
#include <stdio.h>
#include <stdlib.h>

// 定義二元樹節點
struct Node {
    int data;              // 節點存儲的數據
    struct Node* left;    // 指向左子節點的指標
    struct Node* right;   // 指向右子節點的指標
};

// 創建新節點的函數
struct Node* createNode(int data) {
    struct Node* newNode = (struct Node*)malloc(sizeof(struct Node));
    newNode->data = data;
    newNode->left = NULL;
    newNode->right = NULL;
    return newNode;
}
```

這段程式碼做了什麼呢？

1. 我們首先引入了標準輸入輸出和記憶體管理的庫。
2. 接著定義了一個 `Node` 結構，裡面包含了三個部分：`data`（存儲的數據）、`left`（指向左子節點的指標）、`right`（指向右子節點的指標）。
3. 最後，我們寫了一個 `createNode` 函數，用來創建一個新的節點。

## 二元樹的走訪

走訪（Traversing）是指按照特定的順序訪問二元樹中的每一個節點。常見的走訪方式有三種：

1. **前序走訪（Pre-order Traversal）**：訪問根節點 -> 左子樹 -> 右子樹。
2. **中序走訪（In-order Traversal）**：訪問左子樹 -> 根節點 -> 右子樹。
3. **後序走訪（Post-order Traversal）**：訪問左子樹 -> 右子樹 -> 根節點。

以下是一個前序走訪的範例程式碼：

```c
// 前序走訪函數
void preOrder(struct Node* root) {
    if (root == NULL) {
        return; // 若節點為空，直接返回
    }
    printf("%d ", root->data); // 訪問根節點
    preOrder(root->left);       // 遞迴訪問左子樹
    preOrder(root->right);      // 遞迴訪問右子樹
}
```

在這段程式碼中，我們定義了一個 `preOrder` 函數來進行前序走訪。它接受一個節點指標作為參數，首先檢查該節點是否為空，如果不是，就印出節點的數據，然後遞迴訪問左子樹和右子樹。

## 初學者常見錯誤提醒

1. **記憶體管理**：在使用 `malloc` 之後，記得要使用 `free` 釋放不再需要的記憶體，避免記憶體洩漏。
2. **遞迴終止條件**：在寫遞迴函數時，請確保有正確的終止條件，否則會導致無限遞迴，造成程式崩潰。
3. **指標使用**：注意指標的使用，不要嘗試訪問 NULL 指標，這會導致程式錯誤。

透過這篇文章，你已經學會了二元樹的基本概念、節點結構以及如何進行走訪。希望這些知識能幫助你在 C 語言的學習旅程中更進一步！