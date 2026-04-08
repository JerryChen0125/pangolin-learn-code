# 動態記憶體配置：`malloc`、`calloc` 和 `free`

在 C 語言中，有時候我們需要在程式運行時動態地分配記憶體空間。這就涉及到「動態記憶體配置」的概念。今天，我們將會學習三個重要的函數：`malloc`、`calloc` 和 `free`。讓我們一起來了解這些函數的用法和意義！

## 什麼是動態記憶體配置？

想像一下，當你搬家時可能需要的空間。你可以選擇在家裡預先準備一個固定大小的儲物室（這就像我們通常在程式中使用靜態記憶體），但是如果你的東西變多了，儲物室就不夠用了。這時候，你可以選擇租一個可變大小的儲物室，根據需求來決定要多大（這就是動態記憶體配置的概念）。

在 C 語言中，動態記憶體配置允許我們在程式執行時根據需要分配和釋放記憶體。

## `malloc` 函數

`malloc`（memory allocation）是用來分配一塊指定大小的記憶體。其語法如下：

```c
void* malloc(size_t size);
```

- `size` 是你想要分配的記憶體大小（以位元組為單位）。
- `malloc` 會回傳一個指向這塊記憶體的指針。

### 使用範例

以下是一個使用 `malloc` 的簡單範例，該範例分配一個整數陣列的記憶體：

```c
#include <stdio.h>
#include <stdlib.h>

int main() {
    int n;

    printf("請輸入你想要的整數數量：");
    scanf("%d", &n);

    // 使用 malloc 分配記憶體
    int *arr = (int *)malloc(n * sizeof(int));

    // 檢查記憶體是否分配成功
    if (arr == NULL) {
        printf("記憶體分配失敗！\n");
        return 1;
    }

    // 輸入數值
    for (int i = 0; i < n; i++) {
        printf("請輸入第 %d 個整數：", i + 1);
        scanf("%d", &arr[i]);
    }

    // 輸出數值
    printf("你輸入的整數是：");
    for (int i = 0; i < n; i++) {
        printf("%d ", arr[i]);
    }
    printf("\n");

    // 釋放記憶體
    free(arr);

    return 0;
}
```

在這個範例中，我們使用 `malloc` 分配了一個整數陣列的空間，然後讓使用者輸入數值，最後輸出這些數值並釋放記憶體。

## `calloc` 函數

`calloc`（contiguous allocation）與 `malloc` 類似，但它會初始化分配的記憶體為零。其語法如下：

```c
void* calloc(size_t num, size_t size);
```

- `num` 是你想要分配的元素數量。
- `size` 是每個元素的大小（以位元組為單位）。

### 使用範例

以下是一個使用 `calloc` 的簡單範例：

```c
#include <stdio.h>
#include <stdlib.h>

int main() {
    int n;

    printf("請輸入你想要的整數數量：");
    scanf("%d", &n);

    // 使用 calloc 分配記憶體
    int *arr = (int *)calloc(n, sizeof(int));

    // 檢查記憶體是否分配成功
    if (arr == NULL) {
        printf("記憶體分配失敗！\n");
        return 1;
    }

    // 輸入數值
    for (int i = 0; i < n; i++) {
        printf("請輸入第 %d 個整數：", i + 1);
        scanf("%d", &arr[i]);
    }

    // 輸出數值
    printf("你輸入的整數是：");
    for (int i = 0; i < n; i++) {
        printf("%d ", arr[i]);
    }
    printf("\n");

    // 釋放記憶體
    free(arr);

    return 0;
}
```

在這個範例中，`calloc` 會自動將新分配的整數陣列初始化為 0。

## `free` 函數

無論你使用 `malloc` 還是 `calloc`，在不再需要使用這塊記憶體時，都應該使用 `free` 函數來釋放記憶體，以避免記憶體洩漏。其語法如下：

```c
void free(void* ptr);
```

- `ptr` 是指向要釋放的記憶體的指針。

## 常見錯誤提醒

1. **未檢查記憶體分配是否成功**：使用 `malloc` 或 `calloc` 之後，應該檢查返回的指針是否為 `NULL`，這表示記憶體分配失敗。

2. **忘記釋放記憶體**：在使用完動態分配的記憶體後，一定要用 `free` 釋放它，否則會導致記憶體洩漏。

3. **使用已釋放的記憶體**：釋放記憶體後，不要再使用指向該記憶體的指針，這會導致未定義行為。

4. **分配的記憶體大小不正確**：在使用 `malloc` 和 `calloc` 時，確保分配的大小正確，否則可能會導致程式崩潰或無法預期的行為。

## 總結

今天我們學習了如何在 C 語言中使用 `malloc` 和 `calloc` 來動態分配記憶體，還有如何使用 `free` 來釋放記憶體。希望這篇文章能幫助你理解動態記憶體的概念，並能在你的程式中正確運用這些函數！