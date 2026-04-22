--- 
Source: https://www.w3schools.com/c/c_variables.php 
--- 

# C Variables

[❮ Previous](c_comments.php)
[Next ❯](c_variables_format.php)

---



## Variables

Variables are containers for storing data values, like numbers and characters.

You can think of a variable as a named box where you keep a value that can be used later.

In C, variables must have a specific **type**, which tells the program what kind of data the variable can store.

* `int` - stores whole numbers (integers), such as `123` or `-123`
* `float` - stores numbers with decimals, such as `19.99` or `-19.99`
* `char` - stores a single character, such as `'a'` or `'B'`.
  Characters are surrounded by **single quotes**



---



## Declaring (Creating) Variables

To create a variable, you must specify the **type** and give the variable a **name**.

You can also assign a value at the same time:

### Syntax

*type* *variableName* = *value*;

Where *type* is one of the C data types (such as `int`),
and *variableName* is the name you choose (for example **x** or **myNum**).

The equal sign `=` is used to assign a value to the variable.

So, to create a variable that should store a number, look at the following example:

### Example

Create a variable named **myNum** of type `int` and assign the value **15**:

int myNum = 15;

You can also declare a variable first and assign a value later:

### Example

// Declare a variable  
int myNum;  
  
// Assign a value later  
myNum = 15;

**Tip:** Variable names should be meaningful, so your code is easier to understand.



---

---



## Output Variables

You learned from the [output chapter](c_output.php) that you can print text using the `printf()` function:

### Example

printf("Hello World!");

[Try it Yourself »](tryc.php?filename=demo_variables_printf)

In many other programming languages (like [Python](/python/default.asp), [Java](/java/default.asp), and [C++](/cpp/default.asp)), you would normally use a
**print function** to display the value of a variable. However, this is not possible in C:

### Example

int myNum = 15;  
printf(myNum); // This will cause an error

[Try it Yourself »](tryc.php?filename=demo_variables_printf_err)

To print variables in C, you must use something called [format specifiers](c_variables_format.php).

Don't worry - this will be explained clearly in the next chapter.



---

---

  

[❮ Previous](c_comments.php)
[Next ❯](c_variables_format.php)

[★
+1](https://profile.w3schools.com/log-in?redirect_url=https%3A%2F%2Fmy-learning.w3schools.com "Your W3Schools Profile")

[Sign in to track progress](https://profile.w3schools.com/log-in?redirect_url=https%3A%2F%2Fpathfinder.w3schools.com "Sign in to track your progress")