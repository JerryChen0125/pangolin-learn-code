# 記憶體佈局：Stack、Heap 和全域區段

在學習 C 語言的過程中，我們會需要了解記憶體的佈局。記憶體就像是一個大型的倉庫，裡面可以存放我們的資料和變數。這個倉庫可以分成不同的區域，而這些區域就稱為「記憶體區段」。今天我們要介紹的是三個主要的記憶體區段：**Stack（堆疊區）、Heap（堆區）**和**全域區段**。

## 一、Stack（堆疊區）

### 什麼是 Stack？

Stack 是一種後進先出（LIFO，Last In First Out）的資料結構。想像一下 Stack 就像是一個餐盤堆疊的盒子，最上面的盤子可以最先被取走。當你在程式中宣告變數時，這些變數會被放在 Stack 中。

### 使用情境

在函數內部宣告的變數（例如：局部變數）會存放在 Stack 中，當函數執行完畢後，這些變數會自動被清除。

### 範例程式碼

```c
#include <stdio.h>

void function() {
    int localVar = 10; // 局部變數，存放在 Stack 中
    printf("Local variable value: %d\n", localVar);
}

int main() {
    function();
    // localVar 在這裡無法訪問，因為它在函數結束後會被清除
    return 0;
}
```

## 二、Heap（堆區）

### 什麼是 Heap？

Heap 是一個可以動態分配記憶體的區域。想像 Heap 就像是一個大型的儲物櫃，隨時可以放東西或取東西，但你需要特別的工具（函數）來操作它。

### 使用情境

當你需要在程式執行時動態地分配記憶體（例如：不知道要使用多少記憶體的情況下），可以使用 Heap。這通常透過 `malloc()` 或 `free()` 來實現。

### 範例程式碼

```c
#include <stdio.h>
#include <stdlib.h> // 包含 malloc 和 free 的函式庫

int main() {
    int *ptr;
    ptr = (int *)malloc(sizeof(int)); // 在 Heap 中分配一個整數的空間

    if (ptr == NULL) {
        printf("Memory allocation failed!\n");
        return 1; // 如果分配失敗，返回錯誤
    }

    *ptr = 20; // 將值存入 Heap 中的變數
    printf("Value in heap: %d\n", *ptr);

    free(ptr); // 釋放 Heap 中的記憶體
    return 0;
}
```

## 三、全域區段

### 什麼是全域區段？

全域區段是用來存放全域變數的地方。這些變數在程式的整個生命週期中都會存在，無論你在哪個函數中都可以訪問。

### 使用情境

當你需要在多個函數中共享同一個變數時，可以使用全域變數。

### 範例程式碼

```c
#include <stdio.h>

int globalVar = 30; // 全域變數

void function() {
    printf("Global variable value: %d\n", globalVar);
}

int main() {
    function();
    printf("Accessing global variable in main: %d\n", globalVar);
    return 0;
}
```

## 常見錯誤提醒

1. **使用未初始化的變數**：在 Stack 或 Heap 中，如果你沒有給變數賦值，直接使用它可能會導致錯誤。
   
2. **忘記釋放 Heap 的記憶體**：如果你在 Heap 中分配了記憶體，但忘記使用 `free()` 釋放它，會造成記憶體洩漏，這樣會影響到程式的性能。

3. **全域變數的命名衝突**：在不同的檔案中若使用相同的全域變數名稱，可能會導致不必要的錯誤，建議加上前綴來區分。

透過這篇文章，希望能幫助你更清楚地了解 Stack、Heap 和全域區段的概念，並在寫 C 語言程式時不再迷惘！