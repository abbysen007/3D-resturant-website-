import React from 'react';
import { motion } from 'motion/react';
import { Check, ChefHat, Package, Bike, Home, ClipboardCheck } from 'lucide-react';
import { OrderRecord, OrderStatus } from '../types/cafe';
import { getSettings } from '../services/dataService';
import { MOTION_EASINGS } from '../config/motionTokens';
import { useMotionMode } from './MotionPrimitives';

interface OrderTimelineProps {
  order: OrderRecord;
}

export const OrderTimeline: React.FC<OrderTimelineProps> = ({ order }) => {
  const settings = getSettings();
  const motionMode = useMotionMode();

  const deliverySteps: Array<{
    status: OrderStatus;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      status: 'confirmed',
      label: 'Order Confirmed',
      desc: `Received at ${settings.cafeName}.`,
      icon: ClipboardCheck,
    },
    {
      status: 'preparing',
      label: 'Preparing Fresh',
      desc: 'Kitchen is crafting your staples, shakes & mocktails.',
      icon: ChefHat,
    },
    {
      status: 'ready',
      label: 'Packed & Ready',
      desc: 'Quality-checked and sealed for dispatch.',
      icon: Package,
    },
    {
      status: 'out_for_delivery',
      label: 'Out for Delivery',
      desc: 'Delivery partner is en route to your address.',
      icon: Bike,
    },
    {
      status: 'delivered',
      label: 'Delivered',
      desc: `Enjoy your meal from ${settings.cafeName}!`,
      icon: Home,
    },
  ];

  const pickupSteps = deliverySteps
    .filter((s) => s.status !== 'out_for_delivery')
    .map((s) =>
      s.status === 'delivered'
        ? { ...s, label: 'Completed', desc: 'Served fresh! Thank you for visiting us.' }
        : s
    );

  const steps = order.orderType === 'delivery' ? deliverySteps : pickupSteps;
  const activeIdx = steps.findIndex((s) => s.status === order.status);

  return (
    <div className="tch-card p-6">
      <h3 className="font-serif text-xl font-bold text-ink mb-5">Live Progress</h3>

      <div className="space-y-4">
        {steps.map((step, idx) => {
          const Icon = step.icon;
          const isCompleted = activeIdx > idx || order.status === 'delivered';
          const isCurrent = activeIdx === idx && order.status !== 'delivered';

          return (
            <div key={step.status} className="flex items-start gap-4">
              <div className="flex flex-col items-center">
                <div
                  className={`relative w-9 h-9 rounded-full flex items-center justify-center border-2 transition-all ${
                    isCompleted
                      ? 'bg-mint border-mint text-white'
                      : isCurrent
                      ? 'bg-primary border-primary text-on-primary shadow-md'
                      : 'bg-surface-2 border-line text-muted'
                  }`}
                >
                  {isCurrent && motionMode !== 'reduced' && (
                    <span className="absolute -inset-1 rounded-full border-2 border-primary/40 animate-ping" />
                  )}
                  {isCompleted ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                </div>
                {idx < steps.length - 1 && (
                  <div className="relative w-0.5 h-8 mt-1 bg-line overflow-hidden rounded-full">
                    <motion.div
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: isCompleted ? 1 : 0 }}
                      transition={{ duration: 0.45, ease: MOTION_EASINGS.expoOut }}
                      className="absolute inset-0 bg-mint origin-top"
                    />
                  </div>
                )}
              </div>

              <div className="pt-1">
                <p
                  className={`font-serif text-lg font-bold leading-none ${
                    isCompleted || isCurrent ? 'text-ink' : 'text-muted/65'
                  }`}
                >
                  {step.label}
                </p>
                <p className="text-xs text-muted mt-1">{step.desc}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
