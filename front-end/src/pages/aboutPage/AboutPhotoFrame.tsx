import Icon from '../../components/Icon'
import { revealOnScroll } from '../../utils/revealOnScroll'
import type { AboutPhoto } from './aboutContent'

type Props = { photo: AboutPhoto; caption?: string; placeholderText?: string; className?: string }

export default function AboutPhotoFrame({ photo, caption, placeholderText = 'Registro da feira em breve', className = '' }: Props) {
    return (
        <figure className={`about-photo ${className}${photo.src ? '' : ' is-reserved'}`} data-home-reveal-card>
            <div className="about-photo-visual" ref={revealOnScroll}>
                {photo.src ? (
                    <img src={photo.src} alt={photo.alt} style={{ objectPosition: photo.position }} loading="lazy" decoding="async" />
                ) : (
                    <div className="about-photo-placeholder">
                        <span className="about-photo-icon"><Icon name="image" /></span>
                        <span>{placeholderText}</span>
                    </div>
                )}
            </div>
            {caption && <figcaption>{caption}</figcaption>}
        </figure>
    )
}
