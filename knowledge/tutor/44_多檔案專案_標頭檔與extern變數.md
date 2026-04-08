# 多檔案專案：標頭檔與 extern 變數

在學習 C 語言的過程中，當我們的程式變得越來越大時，將所有的程式碼寫在一個檔案裡會變得非常混亂。因此，我們需要學會如何將程式碼分成多個檔案。而在這些多檔案專案中，標頭檔和 `extern` 變數是非常重要的概念。

## 觀念解釋

### 標頭檔（Header File）

標頭檔是一種特殊的檔案，通常以 `.h` 為副檔名。它的主要作用是定義函數的原型和變數的宣告，讓其他檔案可以使用這些函數或變數。想像一下，標頭檔就像是一個菜單，告訴你這個餐廳提供哪些菜色，但不會告訴你每道菜是怎麼做的。

### extern 變數

`extern` 變數用來告訴編譯器，某個變數是在其他檔案中定義的。這樣可以讓不同檔案之間共享變數。想像你和朋友在不同的房間，但你們都在使用同一支電話。雖然你們在不同的地方，但可以透過那支電話傳遞消息。

## 程式碼範例

以下是一個簡單的 C 語言範例，展示如何使用標頭檔和 `extern` 變數。

### 檔案結構

```
/多檔案專案
│
├── main.c
├── functions.c
└── functions.h
```

### functions.h（標頭檔）

```c
#ifndef FUNCTIONS_H
#define FUNCTIONS_H

extern int sharedVariable; // 宣告一個外部變數
void printMessage(); // 函數原型

#endif // FUNCTIONS_H
```

### functions.c（實作檔）

```c
#include <stdio.h>
#include "functions.h"

int sharedVariable = 10; // 定義變數

void printMessage() {
    printf("共享變數的值是：%d\n", sharedVariable);
}
```

### main.c（主程式檔）

```c
#include <stdio.h>
#include "functions.h"

int main() {
    printMessage(); // 呼叫函數
    sharedVariable = 20; // 修改共享變數的值
    printMessage(); // 再次呼叫函數
    return 0;
}
```

## 如何編譯

在終端機中，使用以下指令來編譯這個專案：

```
gcc main.c functions.c -o my_program
```

執行程式：

```
./my_program
```

你應該會看到以下輸出：

```
共享變數的值是：10
共享變數的值是：20
```

## 初學者常見錯誤提醒

1. **忘記包含標頭檔**：在使用函數或變數之前，一定要在每個檔案中包含相應的標頭檔，否則編譯器會找不到這些函數或變數。

2. **使用 extern 變數時未定義**：如果在一個檔案中使用 `extern` 宣告變數，但在其他檔案中忘記定義，會導致連結錯誤。確保在某個檔案中定義該變數。

3. **標頭檔重複包含**：為了避免標頭檔被重複包含，可以使用 `#ifndef` 和 `#define` 來進行防護，這樣可以避免重複定義的問題。

學會了標頭檔和 `extern` 變數後，你就能夠更靈活地管理你的 C 語言專案了！希望這篇文章能幫助你在多檔案專案中更得心應手！