document.addEventListener("DOMContentLoaded", () => {
    const sections = document.querySelectorAll(".feature-section");
    const navItems = document.querySelectorAll(".feature-nav-item");
    const readingProgress = document.getElementById("readingProgress");

    const updateNavState = (activeId) => {
        let activeIndex = -1;

        navItems.forEach((item, index) => {
            if (item.getAttribute("href") === `#${activeId}`) {
                activeIndex = index;
            }
        });

        navItems.forEach((item, index) => {
            item.classList.remove("active", "completed");

            if (index === activeIndex) {
                item.classList.add("active");
            }

            if (index < activeIndex) {
                item.classList.add("completed");
            }
        });
    };

    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) {
                    return;
                }

                const id = entry.target.getAttribute("id");
                updateNavState(id);
            });
        },
        {
            rootMargin: "-35% 0px -50% 0px"
        }
    );

    sections.forEach((section) => {
        observer.observe(section);
    });

    navItems.forEach((item) => {
        item.addEventListener("click", () => {
            const targetId = item.getAttribute("href").replace("#", "");
            updateNavState(targetId);
        });
    });

    const updateReadingProgress = () => {
        const scrollTop = window.scrollY;

        const documentHeight =
            document.documentElement.scrollHeight -
            window.innerHeight;

        const progress =
            documentHeight > 0
                ? scrollTop / documentHeight
                : 0;

        readingProgress.style.width =
            `${Math.min(progress * 100, 100)}%`;
    };

    window.addEventListener("scroll", updateReadingProgress, {
        passive: true
    });

    updateReadingProgress();
    const sliders = document.querySelectorAll(".feature-slider");

    sliders.forEach((slider) => {
        const slides = slider.querySelectorAll(".feature-slide");
        const prevButton = slider.querySelector(".slider-prev");
        const nextButton = slider.querySelector(".slider-next");
        const dotsContainer = slider.querySelector(".slider-dots");

        let currentIndex = 0;

        slides.forEach((_, index) => {
            const dot = document.createElement("button");

            dot.classList.add("slider-dot");
            dot.type = "button";
            dot.setAttribute("aria-label", `切換至第 ${index + 1} 張圖片`);

            if (index === 0) {
                dot.classList.add("active");
            }

            dot.addEventListener("click", () => {
                showSlide(index);
            });

            dotsContainer.appendChild(dot);
        });

        const dots = dotsContainer.querySelectorAll(".slider-dot");

        const showSlide = (index) => {
            slides[currentIndex].classList.remove("active");
            dots[currentIndex].classList.remove("active");

            currentIndex = index;

            if (currentIndex < 0) {
                currentIndex = slides.length - 1;
            }

            if (currentIndex >= slides.length) {
                currentIndex = 0;
            }

            slides[currentIndex].classList.add("active");
            dots[currentIndex].classList.add("active");
        };

        prevButton.addEventListener("click", () => {
            showSlide(currentIndex - 1);
        });

        nextButton.addEventListener("click", () => {
            showSlide(currentIndex + 1);
        });
    });
});