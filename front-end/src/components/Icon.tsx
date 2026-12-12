import type { CSSProperties } from 'react'
import {
    faArrowLeft,
    faArrowRight,
    faBars,
    faBoxOpen,
    faCalculator,
    faCalendarDays,
    faCheck,
    faChevronDown,
    faChevronLeft,
    faChevronRight,
    faCircleInfo,
    faCircleExclamation,
    faCircleCheck,
    faClipboardList,
    faClock,
    faCode,
    faComments,
    faEnvelope,
    faEye,
    faEyeSlash,
    faFilter,
    faImage,
    faLaptopCode,
    faLayerGroup,
    faLocationDot,
    faMagnifyingGlass,
    faMapLocationDot,
    faMessage,
    faMoon,
    faPen,
    faPenToSquare,
    faPercent,
    faPlus,
    faQuestion,
    faRocket,
    faSeedling,
    faShieldHalved,
    faSliders,
    faStore,
    faSun,
    faTableCellsLarge,
    faTrash,
    faUser,
    faUserShield,
    faUsers,
    faXmark,
} from '@fortawesome/free-solid-svg-icons'
import { faInstagram, faWhatsapp } from '@fortawesome/free-brands-svg-icons'

const icons = {
    arrowLeft: faArrowLeft,
    arrowRight: faArrowRight,
    menu: faBars,
    box: faBoxOpen,
    calculator: faCalculator,
    dashboard: faTableCellsLarge,
    calendar: faCalendarDays,
    check: faCheck,
    circleCheck: faCircleCheck,
    clipboard: faClipboardList,
    code: faCode,
    chevronDown: faChevronDown,
    chevronLeft: faChevronLeft,
    chevronRight: faChevronRight,
    error: faCircleExclamation,
    information: faCircleInfo,
    clock: faClock,
    comments: faComments,
    email: faEnvelope,
    eye: faEye,
    eyeSlash: faEyeSlash,
    filter: faFilter,
    image: faImage,
    laptopCode: faLaptopCode,
    layers: faLayerGroup,
    instagram: faInstagram,
    location: faLocationDot,
    magnifyingGlass: faMagnifyingGlass,
    map: faMapLocationDot,
    message: faMessage,
    moon: faMoon,
    pen: faPen,
    edit: faPenToSquare,
    percent: faPercent,
    plus: faPlus,
    question: faQuestion,
    rocket: faRocket,
    seedling: faSeedling,
    shieldCheck: faShieldHalved,
    sliders: faSliders,
    store: faStore,
    sun: faSun,
    trash: faTrash,
    user: faUser,
    userShield: faUserShield,
    users: faUsers,
    whatsapp: faWhatsapp,
    close: faXmark,
} as const

export type IconName = keyof typeof icons

function Icon({
    name,
    className,
    style,
}: {
    name: IconName
    className?: string
    style?: CSSProperties
}) {
    const [width, height, , , pathData] = icons[name].icon
    const paths = Array.isArray(pathData) ? pathData : [pathData]

    return (
        <svg
            className={['font-awesome-icon', className].filter(Boolean).join(' ')}
            viewBox={`0 0 ${width} ${height}`}
            style={style}
            aria-hidden="true"
            focusable="false"
        >
            {paths.map((path, index) => <path key={index} d={path} fill="currentColor" stroke="none" />)}
        </svg>
    )
}

export default Icon
