document.addEventListener("DOMContentLoaded", () => {
    const grid = document.getElementById("grid");
    const progressText = document.getElementById("progress-text");
    const progressFill = document.getElementById("progress-fill");
    const creditsText = document.getElementById("credits-text");

    // ===== CLAVE LOCALSTORAGE METALURGICA =====
    const STORAGE_KEY = "approvedCourses_METALURGICA";

    // ===== CARGAR RAMOS APROBADOS DESDE LOCALSTORAGE =====
    let approved = [];

    try {
        approved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];

        if (!Array.isArray(approved)) {
            approved = [];
        }
    } catch (e) {
        approved = [];
    }

    // ===== ESTADO TEMPORAL DEL MODO EDICION =====
    let editMode = false;
    let editBaseApproved = null;
    let editApproved = null;
    let unlockProvisionalCourses = false;

    function getActiveApproved() {
        return editMode ? editApproved : approved;
    }

    // ===== CONTROLES: MODO EDICION, SWITCH Y DESCARGA =====
    // Esta malla no tiene switch de práctica, así que los controles
    // quedan solos arriba a la derecha.
    const editButtonContainer = document.createElement("div");
    editButtonContainer.id = "edit-mode-container";

    const editButton = document.createElement("button");
    editButton.id = "edit-mode-button";
    editButton.type = "button";
    editButton.className = "edit-mode-button";
    editButton.textContent = "Activar modo edición";

    editButtonContainer.appendChild(editButton);

    // ===== SWITCH PARA DESBLOQUEAR RAMOS DURANTE LA EDICION =====
    const unlockCoursesContainer = document.createElement("div");
    unlockCoursesContainer.id = "unlock-courses-container";
    unlockCoursesContainer.style.display = "none";

    const unlockCoursesLabel = document.createElement("span");
    unlockCoursesLabel.textContent = "Desbloquear ramos";

    const unlockCoursesSwitch = document.createElement("label");
    unlockCoursesSwitch.className = "unlock-courses-switch";

    const unlockCoursesInput = document.createElement("input");
    unlockCoursesInput.type = "checkbox";
    unlockCoursesInput.setAttribute("aria-label", "Desbloquear ramos");

    const unlockCoursesSlider = document.createElement("span");
    unlockCoursesSlider.className = "unlock-courses-slider";

    unlockCoursesSwitch.appendChild(unlockCoursesInput);
    unlockCoursesSwitch.appendChild(unlockCoursesSlider);
    unlockCoursesContainer.appendChild(unlockCoursesLabel);
    unlockCoursesContainer.appendChild(unlockCoursesSwitch);
    editButtonContainer.appendChild(unlockCoursesContainer);

    // ===== BOTON DESCARGAR ESTADO DE LA MALLA =====
    // Queda debajo del modo edición y, al activarlo, debajo del switch.
    const downloadButton = document.createElement("button");
    downloadButton.id = "download-status-button";
    downloadButton.type = "button";
    downloadButton.className = "download-status-button";
    downloadButton.textContent = "Descargar estado de la malla";
    editButtonContainer.appendChild(downloadButton);

    // ===== EN CELULAR, LOS CONTROLES VAN AL FINAL (DESPUES DEL ULTIMO SEMESTRE) =====
    // En computador quedan arriba a la derecha.
    const mobileQuery = window.matchMedia("(max-width: 600px)");
    function placeControls() {
        if (mobileQuery.matches) {
            document.body.append(editButtonContainer);
        } else {
            document.body.prepend(editButtonContainer);
        }
    }
    placeControls();
    mobileQuery.addEventListener("change", placeControls);

    // ===== LISTA COMPLETA DE RAMOS =====
    const allCourses = [];
    const courseMap = {};

    for (let sem in semesters) {
        semesters[sem].forEach(course => {
            allCourses.push(course.code);
            courseMap[course.code] = course;
        });
    }

    // ===== LIMPIEZA AUTOMATICA =====
    approved = approved.filter(code => allCourses.includes(code));

    localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(approved)
    );

    // ===== LOGICA DEL MODO EDICION =====
    unlockCoursesInput.addEventListener("change", () => {
        unlockProvisionalCourses = unlockCoursesInput.checked;
        render();
    });

    editButton.addEventListener("click", () => {
        if (editMode) {
            // Descartar los cambios temporales y volver a los ramos guardados.
            editMode = false;
            editBaseApproved = null;
            editApproved = null;
            unlockProvisionalCourses = false;
            unlockCoursesInput.checked = false;
            unlockCoursesContainer.style.display = "none";
            editButton.textContent = "Activar modo edición";
            editButton.classList.remove("active");
        } else {
            // La edición comienza con una copia de los ramos aprobados actuales.
            editMode = true;
            editBaseApproved = new Set(approved);
            editApproved = [...approved];
            unlockProvisionalCourses = false;
            unlockCoursesInput.checked = false;
            unlockCoursesContainer.style.display = "flex";
            editButton.textContent = "Salir del modo edición";
            editButton.classList.add("active");
        }

        render();
    });

    // ===== VALIDAR PRERREQUISITOS =====
    function isPrerequisiteApproved(code) {
        const activeApproved = getActiveApproved();

        // Con el switch apagado, solo cuentan los ramos que ya estaban
        // aprobados antes de entrar al modo edición.
        if (editMode && !unlockProvisionalCourses) {
            return editBaseApproved.has(code) && activeApproved.includes(code);
        }

        // Con el switch encendido, también cuentan los ramos provisionales.
        return activeApproved.includes(code);
    }

    function isUnlocked(course) {

        if (!course.prereq || course.prereq.length === 0) {
            return true;
        }

        return course.prereq.every(req => isPrerequisiteApproved(req));
    }

    // ===== DESAPROBACION EN CASCADA =====
    function removeWithDependentsFrom(courseList, code) {
        const toRemove = new Set();
        toRemove.add(code);

        let changed = true;

        while (changed) {
            changed = false;

            courseList.forEach(c => {
                const prereq = courseMap[c]?.prereq || [];

                if (
                    prereq.some(p => toRemove.has(p)) &&
                    !toRemove.has(c)
                ) {
                    toRemove.add(c);
                    changed = true;
                }
            });
        }

        return courseList.filter(c => !toRemove.has(c));
    }

    function removeWithDependents(code) {
        if (editMode) {
            editApproved = removeWithDependentsFrom(editApproved, code);
        } else {
            approved = removeWithDependentsFrom(approved, code);
        }
    }

    // ===== CALCULO DE CREDITOS APROBADOS =====
    function calculateApprovedCredits() {
        let total = 0;
        const activeApproved = getActiveApproved();

        for (let sem in semesters) {
            semesters[sem].forEach(course => {
                if (activeApproved.includes(course.code)) {
                    total += Number(course.credits) || 0;
                }
            });
        }

        return total;
    }

    // ===== CALCULO DE CREDITOS TOTALES =====
    function calculateTotalCredits() {
        let total = 0;

        for (let sem in semesters) {
            semesters[sem].forEach(course => {
                total += Number(course.credits) || 0;
            });
        }

        return total;
    }

    // ===== ACTUALIZAR PROGRESO =====
    function updateProgress() {
        const approvedCredits = calculateApprovedCredits();
        const totalCredits = calculateTotalCredits();

        const approvedCourses = getActiveApproved().length;
        const totalCourses = allCourses.length;

        const percent = totalCredits === 0
            ? 0
            : ((approvedCredits / totalCredits) * 100).toFixed(1);

        progressFill.style.width = percent + "%";

        progressText.textContent = `Progreso: ${percent}%`;

        creditsText.innerHTML = `
            Créditos aprobados: ${approvedCredits} / ${totalCredits}<br>
            Ramos aprobados: ${approvedCourses} / ${totalCourses}
        `;
    }

    // ===== RENDER PRINCIPAL =====
    function render() {
        grid.innerHTML = "";

        for (let sem = 1; sem <= 11; sem++) {

            if (!semesters[sem]) continue;

            const semDiv = document.createElement("div");
            semDiv.className = "semester";

            const title = document.createElement("h2");

            title.textContent = `S${sem}`;
            title.classList.add("semester-title");

            // ===== CLIC EN EL SEMESTRE =====
            title.addEventListener("click", () => {

                const courses = semesters[sem];
                const activeApproved = getActiveApproved();

                // Si falta aprobar algún ramo del semestre (esté desbloqueado
                // o no), se aprueba el semestre completo.
                const pendingCourses = courses.filter(course => {
                    return !activeApproved.includes(course.code);
                });

                // ===== APROBAR EL SEMESTRE COMPLETO =====
                if (pendingCourses.length > 0) {

                    pendingCourses.forEach(course => {
                        if (!activeApproved.includes(course.code)) {
                            activeApproved.push(course.code);
                        }
                    });

                } else {

                    // ===== DESAPROBAR RAMOS DEL SEMESTRE =====
                    courses.forEach(course => {
                        if (getActiveApproved().includes(course.code)) {
                            removeWithDependents(course.code);
                        }
                    });
                }

                // En modo edición nunca se guarda en localStorage.
                if (!editMode) {
                    localStorage.setItem(
                        STORAGE_KEY,
                        JSON.stringify(approved)
                    );
                }

                render();
            });

            semDiv.appendChild(title);

            // ===== CREAR RAMOS DEL SEMESTRE =====
            semesters[sem].forEach(course => {

                const div = document.createElement("div");
                div.classList.add("course");

                // =================================
                // ===== COLORES POR SIGLA =====
                // =================================

                if (course.code.startsWith("MAT")) {
                    div.classList.add("mat");
                }

                if (course.code.startsWith("EIQ")) {
                    div.classList.add("eiq");
                }

                if (course.code.startsWith("MET")) {
                    div.classList.add("met");
                }

                if (course.code.startsWith("ICA")) {
                    div.classList.add("ica");
                }

                if (course.code.startsWith("QUI")) {
                    div.classList.add("qui");
                }

                if (course.code.startsWith("FIS")) {
                    div.classList.add("fis");
                }

                if (course.code.startsWith("ING")) {
                    div.classList.add("ing");
                }

                if (course.code.startsWith("FIN")) {
                    div.classList.add("fin");
                }

                if (
                    course.code.startsWith("IER") ||
                    course.code.startsWith("FOFU")
                ) {
                    div.classList.add("rosado");
                }

                if (course.code.startsWith("OPT")) {
                    div.classList.add("opt");
                }

                // ===== INFORMACION DEL RAMO =====
                div.innerHTML = `
                    <strong>${course.code}</strong><br>
                    ${course.name}<br>
                    <small>${course.credits} créditos</small>
                `;

                // ===== ESTADO DEL RAMO =====
                const unlocked = isUnlocked(course);
                const isCourseApproved =
                    getActiveApproved().includes(course.code);

                if (isCourseApproved) {
                    div.classList.add("approved");

                    // Los ramos agregados durante la edición llevan línea azul.
                    if (editMode && !editBaseApproved.has(course.code)) {
                        div.classList.add("provisional");
                    }
                } else if (unlocked) {
                    div.classList.add("available");
                } else {
                    div.classList.add("locked");
                }

                // =================================
                // ===== FLECHA DE PRERREQUISITOS =====
                // =================================

                if (course.prereq && course.prereq.length > 0) {

                    const prereqButton = document.createElement("button");

                    prereqButton.className = "prereq-button";
                    prereqButton.textContent = "▼";
                    prereqButton.type = "button";

                    const prereqContainer = document.createElement("div");

                    prereqContainer.className = "prereq-container";
                    prereqContainer.style.display = "none";

                    const prereqTitle = document.createElement("div");

                    prereqTitle.className = "prereq-title";
                    prereqTitle.textContent = "Prerrequisitos:";

                    prereqContainer.appendChild(prereqTitle);

                    course.prereq.forEach(req => {

                        const prereqCourse = courseMap[req];

                        const prereqItem = document.createElement("div");

                        prereqItem.className = "prereq-item";

                        const prereqName = prereqCourse
                            ? `${req} - ${prereqCourse.name}`
                            : req;

                        prereqItem.textContent = prereqName;

                        if (isPrerequisiteApproved(req)) {
                            prereqItem.classList.add("prereq-approved");
                        } else {
                            prereqItem.classList.add("prereq-not-approved");
                        }

                        prereqContainer.appendChild(prereqItem);
                    });

                    // ===== ABRIR / CERRAR PRERREQUISITOS =====
                    prereqButton.addEventListener("click", (event) => {

                        event.stopPropagation();

                        const abierto =
                            prereqContainer.style.display === "block";

                        if (abierto) {
                            prereqContainer.style.display = "none";
                            prereqButton.textContent = "▼";
                        } else {
                            prereqContainer.style.display = "block";
                            prereqButton.textContent = "▲";
                        }
                    });

                    div.appendChild(prereqButton);
                    div.appendChild(prereqContainer);
                }

                // =================================
                // ===== APROBAR / DESAPROBAR =====
                // =================================

                // Cualquier ramo se puede marcar, aunque esté bloqueado.
                div.addEventListener("click", () => {

                    if (getActiveApproved().includes(course.code)) {

                        removeWithDependents(course.code);

                    } else {

                        getActiveApproved().push(course.code);
                    }

                    // En modo edición nunca se guarda en localStorage.
                    if (!editMode) {
                        localStorage.setItem(
                            STORAGE_KEY,
                            JSON.stringify(approved)
                        );
                    }

                    render();
                });

                semDiv.appendChild(div);
            });

            grid.appendChild(semDiv);
        }

        updateProgress();
    }

    // ===== GENERAR Y DESCARGAR ARCHIVO CON EL ESTADO DE LA MALLA =====
    function formatCourse(course) {
        return `${course.code} - ${course.name} (${course.credits} créditos)`;
    }

    function buildStatusReport() {
        const activeApproved = getActiveApproved();
        const aprobados = [];
        const pendientes = [];
        const desbloqueados = [];
        const bloqueados = [];

        for (let sem = 1; sem <= 11; sem++) {
            if (!semesters[sem]) continue;
            semesters[sem].forEach(course => {
                const entry = { sem, course };
                if (activeApproved.includes(course.code)) {
                    aprobados.push(entry);
                    return;
                }
                pendientes.push(entry);
                if (isUnlocked(course)) {
                    desbloqueados.push(entry);
                } else {
                    bloqueados.push(entry);
                }
            });
        }

        const now = new Date();
        const fecha = now.toLocaleString("es-CL");
        const lines = [];
        const section = (title, list, extra) => {
            lines.push("");
            lines.push(`== ${title} (${list.length}) ==`);
            if (list.length === 0) {
                lines.push("  (ninguno)");
                return;
            }
            let lastSem = null;
            list.forEach(({ sem, course }) => {
                if (sem !== lastSem) {
                    lines.push(`  Semestre ${sem}:`);
                    lastSem = sem;
                }
                lines.push(`    - ${formatCourse(course)}${extra ? extra(course) : ""}`);
            });
        };

        lines.push("ESTADO DE LA MALLA - INGENIERÍA CIVIL METALÚRGICA (meta)");
        lines.push(`Generado: ${fecha}`);
        if (editMode) {
            lines.push("OJO: generado en MODO EDICIÓN (incluye ramos marcados provisionalmente).");
        }
        lines.push(`Créditos aprobados: ${calculateApprovedCredits()} / ${calculateTotalCredits()}`);
        lines.push(`Ramos aprobados: ${aprobados.length} / ${allCourses.length}`);

        lines.push("");
        lines.push("== RESUMEN PARA ARMAR HORARIO (skill crear-horario) ==");
        lines.push("Carrera: meta");
        lines.push(`Aprobados (códigos): ${aprobados.map(e => e.course.code).join(",") || "(ninguno)"}`);
        lines.push(`Desbloqueados sin aprobar (códigos): ${desbloqueados.map(e => e.course.code).join(",") || "(ninguno)"}`);

        section("RAMOS APROBADOS", aprobados);
        section("RAMOS QUE FALTAN POR APROBAR", pendientes);
        section("RAMOS DESBLOQUEADOS (se pueden tomar)", desbloqueados);
        section("RAMOS QUE FALTAN POR DESBLOQUEAR", bloqueados, course => {
            const faltan = (course.prereq || []).filter(req => !isPrerequisiteApproved(req));
            if (faltan.length === 0) return "";
            const textos = faltan.map(req =>
                activeApproved.includes(req)
                    ? `${req} (marcado provisional; activa "Desbloquear ramos" para contarlo)`
                    : req
            );
            return `  [falta: ${textos.join(", ")}]`;
        });

        return lines.join("\n") + "\n";
    }

    downloadButton.addEventListener("click", () => {
        const content = buildStatusReport();
        const blob = new Blob(["\uFEFF" + content], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const today = new Date().toISOString().slice(0, 10);

        const link = document.createElement("a");
        link.href = url;
        link.download = `estado_malla_META_${today}.txt`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    });

    // ===== INICIAR MALLA =====
    render();
});
