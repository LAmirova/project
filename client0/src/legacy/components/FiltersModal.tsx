import { Fragment, useState, useEffect } from 'react';
import { Dialog, Transition } from '@headlessui/react';
import Filters from './Filters';

interface FiltersModalProps {
  open: boolean;
  onClose: () => void;
  filters: {
    section_id?: number;
    category_id?: number;
    subcategory_id?: number;
    min?: number;
    max?: number;
  };
  onChange: (filters: any) => void;
  city: string;
  onCityChange: (city: string) => void;
  onReset: () => void;
}

export default function FiltersModal({
  open,
  onClose,
  filters,
  onChange,
  city,
  onCityChange,
  onReset,
}: FiltersModalProps) {
  const [localFilters, setLocalFilters] = useState(filters);
  const [localCity, setLocalCity] = useState(city);

  useEffect(() => {
    if (open) {
      setLocalFilters(filters);
      setLocalCity(city);
    }
  }, [open, filters, city]);

  const handleApply = () => {
    onChange(localFilters);
    onCityChange(localCity);
    onClose();
  };

  const handleReset = () => {
    setLocalFilters({});
    setLocalCity('');
    onReset();
    onClose();
  };

  return (
    <Transition.Root show={open} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={onClose}>
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-200"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-150"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-black/40" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-hidden">
          <div className="absolute inset-0 overflow-hidden">
            <div className="pointer-events-none fixed inset-y-0 right-0 flex max-w-full">
              <Transition.Child
                as={Fragment}
                enter="transform transition ease-in-out duration-200"
                enterFrom="translate-x-full"
                enterTo="translate-x-0"
                leave="transform transition ease-in-out duration-150"
                leaveFrom="translate-x-0"
                leaveTo="translate-x-full"
              >
                <Dialog.Panel className="pointer-events-auto w-screen max-w-sm">
                  <div className="flex h-full flex-col bg-white shadow-xl">
                    <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
                      <Dialog.Title className="text-base font-semibold">Фильтры</Dialog.Title>
                      <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                        ✕
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Город</label>
                        <input
                          type="text"
                          value={localCity}
                          onChange={(e) => setLocalCity(e.target.value)}
                          placeholder="Введите город"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 focus:border-[#6959FD] outline-none transition"
                        />
                      </div>
                      <Filters 
                        onChange={setLocalFilters}
                        value={localFilters}
                      />
                    </div>
                    <div className="border-t border-gray-100 px-4 py-3 flex justify-between">
                      <button onClick={handleReset} className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 hover:bg-gray-50">
                        Сбросить всё
                      </button>
                      <button onClick={handleApply} className="px-4 py-1.5 text-sm rounded-lg bg-[#6959FD] text-white font-medium hover:bg-[#4B3DB0]">
                        Применить
                      </button>
                    </div>
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </div>
      </Dialog>
    </Transition.Root>
  );
}