import CardGrid from '@/components/moderation/CardGrid'

export default function ModerationQueueCards(){
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="text-xl font-semibold">Модерация — очередь</div>
        <div className="text-sm text-gray-500">Режим карточек с фото/свайпом</div>
      </div>
      <CardGrid />
    </div>
  )
}
